import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { transit_realtime } from 'gtfs-realtime-bindings';
import { Repository } from 'typeorm';
import type { EnvironmentVariables } from '../../config/env.validation';
import { ArrivalReport } from '../../database/entities/community/arrival-report.entity';
import { buildCommunityFeed, type ReportedCall } from './arrival-reports-feed';
import {
  COMMUNITY_FEED_IDS,
  FEED_MAX_AGE_MS,
  FEED_REFRESH_MS,
  FEED_STALE_AFTER_MS,
} from './arrival-reports.constants';

/**
 * Calls of an OTP feed with enough recent reports, each with the median of
 * its reported arrivals (with an even count, the midpoint of the two middle
 * ones).
 */
const REPORTED_CALLS_SQL = `
  SELECT ar.trip_source_id AS "tripSourceId",
         to_char(ar.service_date, 'YYYY-MM-DD') AS "serviceDate",
         ar.stop_sequence AS "stopSequence",
         s.source_id AS "stopSourceId",
         ar.scheduled_at AS "scheduledAt",
         ar.scheduled_departure_at AS "scheduledDepartureAt",
         -- Midpoint median (percentile_cont), which works on numbers only
         to_timestamp(percentile_cont(0.5) WITHIN GROUP
           (ORDER BY extract(epoch FROM ar.observed_at))) AS "observedAt"
  FROM arrival_reports ar
  JOIN routes r ON r.route_id = ar.route_id
  JOIN agencies a ON a.agency_id = r.agency_id
  JOIN stops s ON s.location_id = ar.stop_id
  WHERE a.otp_feed_id = $1 AND ar.observed_at > $2
  GROUP BY ar.trip_source_id, ar.service_date, ar.stop_sequence, s.source_id,
           ar.scheduled_at, ar.scheduled_departure_at
  HAVING count(*) >= $3
`;

/**
 * Keeps in memory, per community feed (COMMUNITY_FEED_IDS), the GTFS-RT
 * TripUpdates built from the arrival reports. Rebuilt every 30 s; OTP polls
 * it with a stop-time-updater.
 */
@Injectable()
export class ArrivalReportsFeedService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(ArrivalReportsFeedService.name);
  private readonly feeds = new Map<string, transit_realtime.FeedMessage>();
  private readonly minReports: number;
  private timer: NodeJS.Timeout | null = null;

  constructor(
    @InjectRepository(ArrivalReport)
    private readonly reportsRepo: Repository<ArrivalReport>,
    config: ConfigService<EnvironmentVariables, true>,
  ) {
    this.minReports = config.get('ARRIVAL_REPORTS_MIN_REPORTS', {
      infer: true,
    });
  }

  onModuleInit(): void {
    void this.refresh();
    this.timer = setInterval(() => void this.refresh(), FEED_REFRESH_MS);
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }
  }

  /** The latest feed; empty if there is none or it is stale. */
  getFeed(feedId: string): transit_realtime.FeedMessage {
    const feed = this.feeds.get(feedId);
    const generatedAt = Number(feed?.header.timestamp ?? 0) * 1000;
    if (!feed || Date.now() - generatedAt > FEED_STALE_AFTER_MS) {
      return buildCommunityFeed([], new Date());
    }
    return feed;
  }

  /** Rebuilds every feed. On error the old one is kept until it is stale. */
  async refresh(now = new Date()): Promise<void> {
    for (const feedId of COMMUNITY_FEED_IDS) {
      try {
        const calls = await this.reportsRepo.query<ReportedCall[]>(
          REPORTED_CALLS_SQL,
          [feedId, new Date(now.getTime() - FEED_MAX_AGE_MS), this.minReports],
        );
        this.feeds.set(feedId, buildCommunityFeed(calls, now));
      } catch (error) {
        this.logger.error(
          `Could not build the ${feedId} arrival reports feed: ${String(error)}`,
        );
      }
    }
  }
}
