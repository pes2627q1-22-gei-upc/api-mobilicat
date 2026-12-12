import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ChatMessage } from '../../database/entities/community/chat-message.entity';
import { ContentReport } from '../../database/entities/community/content-report.entity';
import { Incident } from '../../database/entities/community/incident.entity';
import { TReportStatus, TReportTarget } from '../../database/enums';
import { ChatGateway } from '../chat/chat.gateway';
import { BlocksService } from '../moderation/blocks.service';
import { ResolveReportsDto } from './dto/admin-actions.dto';
import { pageWindow } from './dto/admin-page-query.dto';
import { AdminReportsQueryDto } from './dto/admin-queries.dto';
import type {
  AdminReportedContentDto,
  AdminReportsPageDto,
} from './dto/admin-responses.dto';
import { ReportDecision } from './enums/report-decision.enum';
import { lineName, toUserRef } from './helpers/admin-names.helper';

type Target = Pick<ContentReport, 'targetType' | 'targetId'>;

const keyOf = ({ targetType, targetId }: Target) => `${targetType}:${targetId}`;

/**
 * Reports for the panel. They are decided by content: many users can report
 * the same message, and it is removed or kept once, for all of them.
 */
@Injectable()
export class AdminReportsService {
  constructor(
    @InjectRepository(ContentReport)
    private readonly reportsRepo: Repository<ContentReport>,
    @InjectRepository(ChatMessage)
    private readonly messagesRepo: Repository<ChatMessage>,
    @InjectRepository(Incident)
    private readonly incidentsRepo: Repository<Incident>,
    private readonly blocks: BlocksService,
    private readonly chatGateway: ChatGateway,
  ) {}

  /** Reported contents whose reports are in this state. */
  async count(status: TReportStatus): Promise<number> {
    const row = await this.reportsRepo
      .createQueryBuilder('report')
      .select('COUNT(DISTINCT (report.target_type, report.target_id))', 'total')
      .where('report.status = :status', { status })
      .getRawOne<{ total: string }>();
    return Number(row?.total ?? 0);
  }

  /** A page of reported contents, the last reported (or decided) first. */
  async findPage(query: AdminReportsQueryDto): Promise<AdminReportsPageDto> {
    const { status } = query;
    const { skip, take } = pageWindow(query);
    const [targets, total] = await Promise.all([
      this.reportsRepo
        .createQueryBuilder('report')
        .select('report.target_type', 'targetType')
        .addSelect('report.target_id', 'targetId')
        .where('report.status = :status', { status })
        .groupBy('report.target_type')
        .addGroupBy('report.target_id')
        .orderBy('MAX(COALESCE(report.resolved_at, report.created_at))', 'DESC')
        // So the pages do not overlap when two have the same time
        .addOrderBy('report.target_id')
        .offset(skip)
        .limit(take)
        .getRawMany<Target>(),
      this.count(status),
    ]);
    if (targets.length === 0) {
      return { items: [], total };
    }

    const reports = await this.reportsRepo.find({
      where: targets.map((target) => ({ ...target, status })),
      relations: {
        reporter: true,
        author: true,
        route: true,
        resolvedBy: true,
      },
      order: { createdAt: 'DESC' },
    });
    const [existing, blocked] = await Promise.all([
      this.findExisting(targets),
      this.blocks.findBlockedIds(reports.map((report) => report.authorId)),
    ]);
    const byTarget = new Map<string, ContentReport[]>();
    for (const report of reports) {
      const key = keyOf(report);
      byTarget.set(key, [...(byTarget.get(key) ?? []), report]);
    }
    return {
      // A decision in between can leave a target without reports
      items: targets.flatMap((target) => {
        const own = byTarget.get(keyOf(target));
        return own
          ? [toContent(own, existing.has(keyOf(target)), blocked)]
          : [];
      }),
      total,
    };
  }

  /**
   * Decides every pending report of a content: 404 if it has none (another
   * administrator may have just decided them). Removing a chat message also
   * takes it out of the chats that are open.
   */
  async resolve(
    adminId: string,
    { targetType, targetId, decision }: ResolveReportsDto,
  ): Promise<void> {
    const remove = decision === ReportDecision.REMOVE;
    const message = await this.reportsRepo.manager.transaction(
      async (manager) => {
        const { affected } = await manager.update(
          ContentReport,
          { targetType, targetId, status: TReportStatus.PENDING },
          {
            status: remove ? TReportStatus.RESOLVED : TReportStatus.DISMISSED,
            resolvedAt: new Date(),
            resolvedById: adminId,
          },
        );
        if (!affected) {
          throw new NotFoundException('No pending reports of this content');
        }
        if (!remove) {
          return null;
        }
        if (targetType === TReportTarget.INCIDENT) {
          // The reports keep a copy of what it said
          await manager.delete(Incident, { incidentId: targetId });
          return null;
        }
        // Null if its author already deleted it
        const found = await manager.findOneBy(ChatMessage, {
          messageId: targetId,
        });
        if (found) {
          await manager.softDelete(ChatMessage, { messageId: targetId });
        }
        return found;
      },
    );
    // Once it is committed
    if (message) {
      this.chatGateway.notifyDeleted(message);
    }
  }

  /** Keys of the targets that are still in the app. */
  private async findExisting(targets: Target[]): Promise<Set<string>> {
    const idsOf = (type: TReportTarget) =>
      targets.filter((t) => t.targetType === type).map((t) => t.targetId);
    const [messages, incidents] = await Promise.all([
      this.messagesRepo.find({
        select: { messageId: true },
        where: { messageId: In(idsOf(TReportTarget.CHAT_MESSAGE)) },
      }),
      this.incidentsRepo.find({
        select: { incidentId: true },
        where: { incidentId: In(idsOf(TReportTarget.INCIDENT)) },
      }),
    ]);
    return new Set([
      ...messages.map((m) =>
        keyOf({
          targetType: TReportTarget.CHAT_MESSAGE,
          targetId: m.messageId,
        }),
      ),
      ...incidents.map((i) =>
        keyOf({ targetType: TReportTarget.INCIDENT, targetId: i.incidentId }),
      ),
    ]);
  }
}

/** Reports of the same content, the latest first, as a row of the panel. */
function toContent(
  reports: ContentReport[],
  exists: boolean,
  blocked: ReadonlySet<string>,
): AdminReportedContentDto {
  const first = reports.at(-1)!;
  return {
    targetType: first.targetType,
    targetId: first.targetId,
    content: first.content,
    exists,
    author: toUserRef(first.author, blocked),
    line: lineName(first.route),
    status: first.status,
    resolvedAt: first.resolvedAt,
    resolvedBy: first.resolvedBy?.nickname ?? null,
    reports: reports.map((report) => ({
      reportId: report.reportId,
      reason: report.reason,
      comment: report.comment,
      createdAt: report.createdAt,
      reporter: report.reporter?.nickname ?? null,
    })),
  };
}
