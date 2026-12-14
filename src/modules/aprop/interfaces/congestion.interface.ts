import type { CongestionLevel } from '../enums/congestion-level.enum';

/** A place to ask AProp! about. */
export interface CongestionLocation {
  /** Any id of the caller's; the estimate comes back under it. */
  id: string;
  latitude: number;
  longitude: number;
  /** Radius around the place in km. Default: 1. */
  radiusKm?: number;
}

/** When the user is expected to be around the places. */
export interface CongestionTimeframe {
  start: Date;
  end: Date;
}

/** Congestion expected around a place, already checked and normalized. */
export interface CongestionEstimate {
  /** From 0.1 (empty) to 1.0 (packed), 2 decimals. */
  factor: number;
  level: CongestionLevel;
  /** Events of AProp! within the radius during the timeframe. */
  eventsCount: number;
}
