import type { RealtimeSnapshot } from './realtime-snapshot.interface';

/**
 * Adapter for one realtime source (a GTFS-RT feed, the TMB API...). Each one
 * is a handler: it is polled every refreshSeconds of its HandlerConfig.
 */
export interface RealtimeFeed {
  readonly handlerId: string;
  /** Downloads the feed and maps its ids to ours by (agency_id, source_id). */
  fetch(): Promise<RealtimeSnapshot>;
}
