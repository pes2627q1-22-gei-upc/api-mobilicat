import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import type { EnvironmentVariables } from '../../config/env.validation';
import { StopRoute } from '../../database/entities/gtfs/stop-route.entity';
import { toOtpId } from '../otp/otp-id.helper';
import { OtpService } from '../otp/otp.service';
import {
  DelayHistoryService,
  type ObservedDelay,
} from './delay-history.service';
import {
  COLLECT_INTERVAL_MS,
  MAX_DELAY_SECONDS,
  REALTIME_FEEDS,
} from './delays.constants';

/** How far ahead the departures are followed. */
const WINDOW_SECONDS = 5 * 60;
const STOPS_PER_QUERY = 250;
/** Per line variant and stop; no line runs that often in the window. */
const DEPARTURES_PER_PATTERN = 20;
/** The OTP sync changes the lines and stops twice a day at most. */
const CALLS_TTL_MS = 60 * 60 * 1000;

// OTP filters by the realtime departure when there is one
const LEAVING_QUERY = `
  query LeavingSoon(
    $ids: [String]
    $startTime: Long!
    $timeRange: Int!
    $numberOfDepartures: Int!
  ) {
    stops(ids: $ids) {
      gtfsId
      stoptimesForPatterns(
        startTime: $startTime
        timeRange: $timeRange
        numberOfDepartures: $numberOfDepartures
        omitNonPickups: true
      ) {
        pattern { route { gtfsId } }
        stoptimes {
          serviceDay
          scheduledDeparture
          realtimeDeparture
          realtime
          realtimeState
          stopPosition
          trip { gtfsId }
        }
      }
    }
  }
`;

interface LeavingQueryResult {
  stops: ({
    gtfsId: string;
    stoptimesForPatterns: {
      pattern: { route: { gtfsId: string } };
      stoptimes: {
        serviceDay: number;
        scheduledDeparture: number;
        realtimeDeparture: number;
        realtime: boolean;
        realtimeState: string;
        stopPosition: number;
        trip: { gtfsId: string };
      }[];
    }[];
  } | null)[];
}

/** Our ids of the lines that call at each stop, by OTP stop and route id. */
type Calls = Map<string, Map<string, { routeId: string; stopId: string }>>;

/** A departure with realtime that has not left yet. */
interface Pending extends ObservedDelay {
  /** Seconds since the epoch. */
  departure: number;
}

/**
 * Saves the real delay of every departure with realtime. The operators only
 * publish predictions, so each departure is followed until it leaves: its
 * last prediction, 2 minutes old at most, is taken as the real time.
 */
@Injectable()
export class DelayCollectorService {
  private readonly logger = new Logger(DelayCollectorService.name);
  private pending = new Map<string, Pending>();
  private calls: { at: number; value: Calls } | null = null;
  private running = false;

  constructor(
    private readonly config: ConfigService<EnvironmentVariables, true>,
    @InjectRepository(StopRoute)
    private readonly stopRoutesRepo: Repository<StopRoute>,
    private readonly otpService: OtpService,
    private readonly history: DelayHistoryService,
  ) {}

  @Interval('delay-history', COLLECT_INTERVAL_MS)
  async collect(): Promise<void> {
    if (!this.config.get('DELAY_HISTORY_ENABLED', { infer: true })) return;
    // A slow run must not overlap with the next one
    if (this.running) return;

    this.running = true;
    try {
      const left = await this.check(Math.floor(Date.now() / 1000));
      this.logger.debug(`${left} departures added to the delay history`);
    } catch (error) {
      this.logger.warn(`Could not collect the delays: ${String(error)}`);
    } finally {
      this.running = false;
    }
  }

  /** Returns how many departures left since the previous check. */
  private async check(now: number): Promise<number> {
    const calls = await this.loadCalls();
    const next = new Map<string, Pending>();
    /** Still to leave, but without a prediction any more. */
    const untracked = new Set<string>();

    const stopIds = [...calls.keys()];
    for (let i = 0; i < stopIds.length; i += STOPS_PER_QUERY) {
      const { stops } = await this.otpService.graphql<LeavingQueryResult>(
        LEAVING_QUERY,
        {
          ids: stopIds.slice(i, i + STOPS_PER_QUERY),
          startTime: now,
          timeRange: WINDOW_SECONDS,
          numberOfDepartures: DEPARTURES_PER_PATTERN,
        },
      );
      for (const stop of stops) {
        for (const { pattern, stoptimes } of stop?.stoptimesForPatterns ?? []) {
          const ids = calls.get(stop!.gtfsId)?.get(pattern.route.gtfsId);
          if (!ids) continue;
          for (const stoptime of stoptimes) {
            const { serviceDay, scheduledDeparture, realtimeDeparture } =
              stoptime;
            const key = [
              stop!.gtfsId,
              stoptime.trip.gtfsId,
              serviceDay,
              stoptime.stopPosition,
            ].join('|');
            const delaySeconds = realtimeDeparture - scheduledDeparture;
            if (
              !stoptime.realtime ||
              stoptime.realtimeState === 'CANCELED' ||
              Math.abs(delaySeconds) > MAX_DELAY_SECONDS
            ) {
              untracked.add(key);
              continue;
            }
            next.set(key, {
              ...ids,
              scheduledAt: new Date((serviceDay + scheduledDeparture) * 1000),
              delaySeconds,
              departure: serviceDay + realtimeDeparture,
            });
          }
        }
      }
    }

    const left = [...this.pending]
      .filter(
        ([key, { departure }]) =>
          !next.has(key) && !untracked.has(key) && departure <= now,
      )
      .map(([, departure]) => departure);
    this.pending = next;
    await this.history.append(left);
    return left.length;
  }

  private async loadCalls(): Promise<Calls> {
    if (this.calls && Date.now() - this.calls.at < CALLS_TTL_MS) {
      return this.calls.value;
    }
    const rows = await this.stopRoutesRepo.find({
      select: {
        stopId: true,
        routeId: true,
        stop: { locationId: true, sourceId: true },
        route: {
          routeId: true,
          sourceId: true,
          agency: { agencyId: true, otpFeedId: true },
        },
      },
      relations: { stop: true, route: { agency: true } },
      where: { route: { agency: { otpFeedId: In(REALTIME_FEEDS) } } },
    });
    const value: Calls = new Map();
    for (const { stopId, routeId, stop, route } of rows) {
      const feedId = route.agency.otpFeedId!;
      const otpStopId = toOtpId(feedId, stop.sourceId);
      const lines =
        value.get(otpStopId) ??
        new Map<string, { routeId: string; stopId: string }>();
      lines.set(toOtpId(feedId, route.sourceId), { routeId, stopId });
      value.set(otpStopId, lines);
    }
    // Empty until the first sync: do not wait an hour to try again
    if (value.size > 0) this.calls = { at: Date.now(), value };
    return value;
  }
}
