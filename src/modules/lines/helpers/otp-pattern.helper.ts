import { fromOtpId } from '../../otp/otp-id.helper';
import { TRAM_FEED_IDS } from '../../tram-realtime/tram-networks';
import type { OtpPattern } from '../interfaces/otp-pattern.interface';

/** 0 or 1, or null when the feed does not give a direction_id. */
export function directionOf(pattern: OtpPattern): 0 | 1 | null {
  return pattern.directionId === 0 || pattern.directionId === 1
    ? pattern.directionId
    : null;
}

/**
 * TRAM gives neither direction_id nor headsign, which would make one direction
 * of the two of a line: the name of the last stop stands in for the headsign.
 * Only for TRAM: Renfe lacks both too, but the patterns of its routes are
 * mostly short runs of one direction, and each would become a direction.
 */
export function withTramHeadsigns(
  feedId: string,
  patterns: OtpPattern[],
): OtpPattern[] {
  if (!(TRAM_FEED_IDS as readonly string[]).includes(feedId)) return patterns;
  return patterns.map((pattern) => ({
    ...pattern,
    headsign: pattern.headsign || (pattern.stops.at(-1)?.name ?? null),
  }));
}

/**
 * The pattern with the most stops of each direction, the longest variant of
 * the line; more trips break a tie. FGC and Renfe give no direction_id, so
 * there the headsign tells the directions apart.
 */
export function pickDirections(patterns: OtpPattern[]): OtpPattern[] {
  const best = new Map<string, OtpPattern>();
  for (const pattern of patterns) {
    const direction = directionOf(pattern);
    const key =
      direction === null
        ? `headsign:${pattern.headsign ?? ''}`
        : `direction:${direction}`;
    const current = best.get(key);
    if (
      !current ||
      pattern.stops.length > current.stops.length ||
      (pattern.stops.length === current.stops.length &&
        pattern.trips.length > current.trips.length)
    ) {
      best.set(key, pattern);
    }
  }

  // direction_id 0, then 1, then the ones without it by headsign
  return [...best.values()].sort(
    (a, b) =>
      (directionOf(a) ?? 2) - (directionOf(b) ?? 2) ||
      (a.headsign ?? '').localeCompare(b.headsign ?? ''),
  );
}

/** The source ids of the stops of the patterns, without repeats. */
export function stopSourceIdsOf(patterns: OtpPattern[]): string[] {
  return [
    ...new Set(
      patterns.flatMap((pattern) =>
        pattern.stops
          .map((stop) => fromOtpId(stop.gtfsId)?.sourceId)
          .filter((id): id is string => id !== undefined),
      ),
    ),
  ];
}
