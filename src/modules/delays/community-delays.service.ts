import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { EnvironmentVariables } from '../../config/env.validation';
import { ArrivalReport } from '../../database/entities/community/arrival-report.entity';
import { expectedDeparture } from '../arrival-reports/arrival-reports-feed';
import { DelayHistoryService } from './delay-history.service';
import {
  COLLECT_INTERVAL_MS,
  MAX_DELAY_SECONDS,
  REPORTS_SETTLE_MS,
} from './delays.constants';

/** A call that gets no more reports. */
interface SettledCall {
  routeId: string;
  stopId: string;
  scheduledAt: Date;
  scheduledDepartureAt: Date;
  /** Median of the reported arrivals. */
  observedAt: Date;
}

/**
 * Marks the reports of every settled call, so each call is used once, and
 * returns the calls to keep. A call with an ambiguous report is left out: the
 * vehicle may have been the one before or after, and so its delay.
 */
const TAKE_SETTLED_QUERY = `
  WITH settled AS (
    SELECT "route_id", "trip_source_id", "service_date", "stop_sequence"
    FROM "arrival_reports"
    WHERE NOT "in_delay_history"
    GROUP BY "route_id", "trip_source_id", "service_date", "stop_sequence"
    HAVING max("observed_at") < $1
  ), taken AS (
    UPDATE "arrival_reports" ar SET "in_delay_history" = true
    FROM settled s
    WHERE NOT ar."in_delay_history"
      AND ar."route_id" = s."route_id"
      AND ar."trip_source_id" = s."trip_source_id"
      AND ar."service_date" = s."service_date"
      AND ar."stop_sequence" = s."stop_sequence"
    RETURNING ar.*
  )
  SELECT "route_id" AS "routeId", "stop_id" AS "stopId",
         "scheduled_at" AS "scheduledAt",
         "scheduled_departure_at" AS "scheduledDepartureAt",
         to_timestamp(percentile_cont(0.5) WITHIN GROUP
           (ORDER BY extract(epoch FROM "observed_at"))) AS "observedAt"
  FROM taken
  GROUP BY "route_id", "trip_source_id", "service_date", "stop_sequence",
           "stop_id", "scheduled_at", "scheduled_departure_at"
  HAVING count(*) >= $2 AND NOT bool_or("is_ambiguous")
`;

/**
 * Adds the arrivals reported by users to the delay history. They are the only
 * real times of the operators without realtime, which DelayCollectorService
 * does not follow.
 */
@Injectable()
export class CommunityDelaysService {
  private readonly logger = new Logger(CommunityDelaysService.name);

  constructor(
    private readonly config: ConfigService<EnvironmentVariables, true>,
    @InjectRepository(ArrivalReport)
    private readonly reportsRepo: Repository<ArrivalReport>,
    private readonly history: DelayHistoryService,
  ) {}

  @Interval('community-delays', COLLECT_INTERVAL_MS)
  async collect(): Promise<void> {
    if (!this.config.get('DELAY_HISTORY_ENABLED', { infer: true })) return;
    try {
      const added = await this.addSettled();
      this.logger.debug(`${added} reported calls added to the delay history`);
    } catch (error) {
      this.logger.warn(`Could not add the arrival reports: ${String(error)}`);
    }
  }

  /** Returns how many calls were added. */
  async addSettled(now = new Date()): Promise<number> {
    const minReports = this.config.get('ARRIVAL_REPORTS_MIN_REPORTS', {
      infer: true,
    });
    // If the history cannot be saved, the reports stay unmarked
    return this.reportsRepo.manager.transaction(async (manager) => {
      const calls: SettledCall[] = await manager.query(TAKE_SETTLED_QUERY, [
        new Date(now.getTime() - REPORTS_SETTLE_MS),
        minReports,
      ]);
      const observed = calls
        .map((call) => ({
          routeId: call.routeId,
          stopId: call.stopId,
          scheduledAt: call.scheduledDepartureAt,
          // The history is about departures, and a report is an arrival
          delaySeconds: Math.round(
            (expectedDeparture(call).getTime() -
              call.scheduledDepartureAt.getTime()) /
              1000,
          ),
        }))
        .filter(
          ({ delaySeconds }) => Math.abs(delaySeconds) <= MAX_DELAY_SECONDS,
        );
      await this.history.append(observed, manager);
      return observed.length;
    });
  }
}
