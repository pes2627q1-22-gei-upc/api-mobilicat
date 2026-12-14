import { CongestionLevel } from '../enums/congestion-level.enum';
import type {
  ApropEstimateRequest,
  ApropLocationRequest,
} from '../interfaces/aprop-api.interface';
import type {
  CongestionEstimate,
  CongestionLocation,
  CongestionTimeframe,
} from '../interfaces/congestion.interface';

export const MIN_FACTOR = 0.1;
export const MAX_FACTOR = 1;
/** Upper bound of LOW and of MEDIUM, as AProp! defines them. */
export const MEDIUM_FROM = 0.4;
export const HIGH_FROM = 0.7;
/** AProp! takes at most this many locations per request. */
export const MAX_LOCATIONS_PER_REQUEST = 100;
export const DEFAULT_RADIUS_KM = 1;
/** Timeframes are widened to these slots so nearby requests share answers. */
export const TIMEFRAME_SLOT_MINUTES = 15;

const LEVEL_ORDER: readonly CongestionLevel[] = [
  CongestionLevel.LOW,
  CongestionLevel.MEDIUM,
  CongestionLevel.HIGH,
];

export function levelOf(factor: number): CongestionLevel {
  if (factor >= HIGH_FROM) return CongestionLevel.HIGH;
  if (factor >= MEDIUM_FROM) return CongestionLevel.MEDIUM;
  return CongestionLevel.LOW;
}

/** The most crowded of the levels, or null if there is none. */
export function worstLevel(
  levels: readonly CongestionLevel[],
): CongestionLevel | null {
  let worst: CongestionLevel | null = null;
  for (const level of levels) {
    if (
      worst === null ||
      LEVEL_ORDER.indexOf(level) > LEVEL_ORDER.indexOf(worst)
    ) {
      worst = level;
    }
  }
  return worst;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isLevel = (value: unknown): value is CongestionLevel =>
  LEVEL_ORDER.includes(value as CongestionLevel);

/**
 * Checks one item of `results`. The factor is clamped to 0.1-1.0 and rounded
 * to 2 decimals; the level is derived from it when missing or unknown; a
 * missing or broken `events_count` is 0. Null when there is no usable id or
 * factor.
 */
export function normalizeResult(
  raw: unknown,
): { id: string; estimate: CongestionEstimate } | null {
  if (!isRecord(raw) || typeof raw.id !== 'string') return null;
  const factor = raw.congestion_factor;
  if (typeof factor !== 'number' || !Number.isFinite(factor)) return null;

  const clamped =
    Math.round(Math.min(MAX_FACTOR, Math.max(MIN_FACTOR, factor)) * 100) / 100;
  const events = raw.events_count;
  return {
    id: raw.id,
    estimate: {
      factor: clamped,
      level: isLevel(raw.level) ? raw.level : levelOf(clamped),
      eventsCount:
        typeof events === 'number' && Number.isInteger(events) && events >= 0
          ? events
          : 0,
    },
  };
}

/**
 * The estimates of a 200 answer by id. Throws if the body is not
 * `{ results: [...] }`; broken items are skipped.
 */
export function parseEstimateResponse(
  body: unknown,
): Map<string, CongestionEstimate> {
  if (!isRecord(body) || !Array.isArray(body.results)) {
    throw new Error('the answer has no results array');
  }
  const estimates = new Map<string, CongestionEstimate>();
  for (const raw of body.results) {
    const result = normalizeResult(raw);
    if (result) estimates.set(result.id, result.estimate);
  }
  return estimates;
}

/** Widens the timeframe to whole slots: start floored, end ceiled. */
export function roundTimeframe(
  { start, end }: CongestionTimeframe,
  slotMinutes = TIMEFRAME_SLOT_MINUTES,
): CongestionTimeframe {
  const slot = slotMinutes * 60_000;
  const from = Math.floor(start.getTime() / slot) * slot;
  const to = Math.max(Math.ceil(end.getTime() / slot) * slot, from);
  return { start: new Date(from), end: new Date(to) };
}

/**
 * Key of the cache: the place rounded to 4 decimals (about 10 m), the radius
 * and the timeframe (already rounded).
 */
export function cacheKeyOf(
  location: CongestionLocation,
  timeframe: CongestionTimeframe,
): string {
  return [
    location.latitude.toFixed(4),
    location.longitude.toFixed(4),
    location.radiusKm ?? DEFAULT_RADIUS_KM,
    timeframe.start.toISOString(),
    timeframe.end.toISOString(),
  ].join('|');
}

export function toLocationRequest(
  location: CongestionLocation,
): ApropLocationRequest {
  return {
    id: location.id,
    latitude: location.latitude,
    longitude: location.longitude,
    radius_km: location.radiusKm ?? DEFAULT_RADIUS_KM,
  };
}

export function toEstimateRequest(
  locations: readonly CongestionLocation[],
  timeframe: CongestionTimeframe,
): ApropEstimateRequest {
  return {
    timeframe: {
      start_time: timeframe.start.toISOString(),
      end_time: timeframe.end.toISOString(),
    },
    locations: locations.map(toLocationRequest),
  };
}

export function chunk<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}
