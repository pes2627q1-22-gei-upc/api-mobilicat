import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Not, Repository } from 'typeorm';
import { ContentReport } from '../../database/entities/community/content-report.entity';
import { User } from '../../database/entities/user/user.entity';
import { TReportStatus, TRole } from '../../database/enums';
import { PushService } from '../notifications/push.service';
import { adminMessage, authorMessage } from './report-messages';

/** Tells the author and the administrators that some content was reported. */
@Injectable()
export class ReportNotifier {
  private readonly logger = new Logger(ReportNotifier.name);

  constructor(
    @InjectRepository(ContentReport)
    private readonly reportsRepo: Repository<ContentReport>,
    @InjectRepository(User) private readonly usersRepo: Repository<User>,
    private readonly push: PushService,
  ) {}

  /**
   * Never throws: the report is already saved, so failing to notify it must
   * not look like an error to who sent it.
   */
  async notify(report: ContentReport): Promise<void> {
    try {
      await this.send(report);
    } catch (error) {
      this.logger.error(`Report ${report.reportId} not notified`, error);
    }
  }

  private async send(report: ContentReport): Promise<void> {
    const {
      reportId,
      reporterId,
      authorId,
      targetType,
      targetId,
      routeId,
      reason,
      createdAt,
    } = report;
    // Only the first one: ten reports of a message are one thing to review.
    // Only older ones count, or two at the same time would silence each other
    const alreadyNotified = await this.reportsRepo.existsBy({
      targetType,
      targetId,
      status: TReportStatus.PENDING,
      reportId: Not(reportId),
      createdAt: LessThan(createdAt),
    });
    if (alreadyNotified) {
      return;
    }
    const admins = await this.usersRepo.find({
      select: { userId: true },
      where: { role: TRole.ADMIN },
    });
    const adminIds = admins
      .map(({ userId }) => userId)
      .filter((id) => id !== reporterId && id !== authorId);

    // The app needs the line to open its chat. Firebase only takes strings, so
    // without a line there is no key
    const target = { targetType, targetId, ...(routeId && { routeId }) };

    // One failing does not stop the other
    const results = await Promise.allSettled([
      this.push.send(
        authorId ? [authorId] : [],
        (language) => authorMessage(language, targetType),
        { type: 'CONTENT_REPORTED', ...target },
      ),
      this.push.send(
        adminIds,
        (language) => adminMessage(language, targetType, reason),
        { type: 'REPORT_TO_REVIEW', ...target },
      ),
    ]);
    for (const result of results) {
      if (result.status === 'rejected') {
        this.logger.error(`Report ${reportId} not notified`, result.reason);
      }
    }
  }
}
