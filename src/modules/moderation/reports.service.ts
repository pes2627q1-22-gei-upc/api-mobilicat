import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import { isUniqueViolation } from '../../common/helpers/unique-violation.helper';
import { ChatMessage } from '../../database/entities/community/chat-message.entity';
import { ContentReport } from '../../database/entities/community/content-report.entity';
import { Incident } from '../../database/entities/community/incident.entity';
import { TIncidentValidation, TReportTarget } from '../../database/enums';
import type { CreateReportDto } from './dto/create-report.dto';
import type { ReportCreatedResponseDto } from './dto/report-created-response.dto';
import { ReportNotifier } from './report-notifier.service';

/** The copy of the content that a report keeps. */
type ReportedContent = Pick<ContentReport, 'content' | 'authorId' | 'routeId'>;

@Injectable()
export class ReportsService {
  constructor(
    @InjectRepository(ContentReport)
    private readonly reportsRepo: Repository<ContentReport>,
    @InjectRepository(ChatMessage)
    private readonly messagesRepo: Repository<ChatMessage>,
    @InjectRepository(Incident)
    private readonly incidentsRepo: Repository<Incident>,
    private readonly notifier: ReportNotifier,
  ) {}

  /**
   * Reports a message or an incident: 404 if it does not exist (or was
   * deleted or dismissed), 403 if the user wrote it, 409 if they already
   * reported it. Its author and the administrators get a push notification.
   */
  async create(
    reporterId: string,
    { targetType, targetId, reason, comment }: CreateReportDto,
  ): Promise<ReportCreatedResponseDto> {
    const reported = await this.findContent(targetType, targetId);
    if (reported.authorId === reporterId) {
      throw new ForbiddenException('You cannot report your own content');
    }
    try {
      const report = await this.reportsRepo.save(
        this.reportsRepo.create({
          reporterId,
          targetType,
          targetId,
          ...reported,
          reason,
          comment: comment || null,
        }),
      );
      // Not awaited: who reports does not wait for Firebase
      void this.notifier.notify(report);
      return { reportId: report.reportId };
    } catch (error) {
      if (isUniqueViolation(error, 'uq_content_reports_reporter_target')) {
        throw new ConflictException('You already reported this content');
      }
      throw error;
    }
  }

  // The app tells these 404 from a missing endpoint by "message"/"incident"
  private async findContent(
    targetType: TReportTarget,
    targetId: string,
  ): Promise<ReportedContent> {
    if (targetType === TReportTarget.CHAT_MESSAGE) {
      const message = await this.messagesRepo.findOneBy({
        messageId: targetId,
      });
      if (!message) {
        throw new NotFoundException(`Message ${targetId} not found`);
      }
      return {
        content: message.content,
        authorId: message.userId,
        routeId: message.routeId,
      };
    }
    const incident = await this.incidentsRepo.findOneBy({
      incidentId: targetId,
      validation: Not(TIncidentValidation.DISMISSED),
    });
    if (!incident) {
      throw new NotFoundException(`Incident ${targetId} not found`);
    }
    return {
      content: incident.description,
      authorId: incident.userId,
      routeId: incident.routeId,
    };
  }
}
