import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { transit_realtime } from 'gtfs-realtime-bindings';
import { TmbApiService } from './tmb-api.service';
import { buildTripUpdatesFeed } from './tmb-feed';
import { matchPredictions } from './tmb-matcher';
import { TmbSchedule } from './tmb-schedule';

const TIME_ZONE = 'Europe/Madrid';
/** How often TMB is asked for new predictions. */
const REFRESH_MS = 30_000;
/** How often the timetable is downloaded again (TMB updates it weekly). */
const SCHEDULE_REFRESH_MS = 24 * 60 * 60 * 1000;
/** Predictions older than this are not served: better none than wrong ones. */
const STALE_AFTER_MS = 2 * 60 * 1000;

/**
 * Turns TMB's realtime API into a GTFS-RT TripUpdates feed for OTP. Every
 * 30 s it asks TMB for the next arrivals, ties each one to a trip of the
 * TMB timetable and keeps the resulting feed in memory.
 */
@Injectable()
export class TmbRealtimeService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TmbRealtimeService.name);
  private schedule: TmbSchedule | null = null;
  private feed: transit_realtime.FeedMessage | null = null;
  private timers: NodeJS.Timeout[] = [];

  constructor(private readonly tmbApi: TmbApiService) {}

  onModuleInit(): void {
    if (!this.tmbApi.isConfigured()) {
      this.logger.warn(
        'TMB_APP_ID / TMB_APP_KEY are not set: the TMB realtime feed is off',
      );
      return;
    }
    // Not awaited, so the API starts without waiting for TMB
    void this.loadSchedule().then(() => this.refresh());
    this.timers = [
      setInterval(() => void this.refresh(), REFRESH_MS),
      setInterval(() => void this.loadSchedule(), SCHEDULE_REFRESH_MS),
    ];
  }

  onModuleDestroy(): void {
    this.timers.forEach((timer) => clearInterval(timer));
  }

  /** The latest feed; empty if there is none or it is stale. */
  getFeed(): transit_realtime.FeedMessage {
    const generatedAt = Number(this.feed?.header.timestamp ?? 0) * 1000;
    if (!this.feed || Date.now() - generatedAt > STALE_AFTER_MS) {
      return buildTripUpdatesFeed([], new Date());
    }
    return this.feed;
  }

  /** Downloads and indexes the TMB timetable. Keeps the old one on error. */
  private async loadSchedule(): Promise<void> {
    try {
      const zip = await this.tmbApi.downloadGtfs();
      this.schedule = TmbSchedule.fromZip(zip);
      this.logger.log('TMB timetable loaded');
    } catch (error) {
      this.logger.error(`Could not load the TMB timetable: ${String(error)}`);
    }
  }

  /** Asks TMB for predictions and rebuilds the feed. */
  private async refresh(): Promise<void> {
    if (!this.schedule) {
      return;
    }
    try {
      const predictions = await this.tmbApi.fetchPredictions();
      const calls = matchPredictions(predictions, this.schedule, TIME_ZONE);
      this.feed = buildTripUpdatesFeed(calls, new Date());
      this.logger.debug(
        `TMB: ${calls.length} of ${predictions.length} predictions matched`,
      );
    } catch (error) {
      // The previous feed is kept until it gets stale
      this.logger.error(`Could not refresh TMB predictions: ${String(error)}`);
    }
  }
}
