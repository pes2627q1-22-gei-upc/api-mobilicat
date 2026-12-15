import { decodePolyline } from '../../../common/helpers/polyline.helper';
import type { Position } from './estimate-position.helper';

/** A pattern of OTP: its stops in order and the path they are on. */
export interface TrackPattern {
  stops: { gtfsId: string; lat: number | null; lon: number | null }[];
  patternGeometry: { points: string | null } | null;
}

/** Key of the track from one stop to the next one, with their OTP ids. */
export function trackKey(fromStopId: string, toStopId: string): string {
  return `${fromStopId}>${toStopId}`;
}

/**
 * Cuts the path of each pattern at its stops: the track between every two
 * consecutive stops. A straight line where the pattern has no path.
 */
export function toStopTracks(
  patterns: TrackPattern[],
): Map<string, Position[]> {
  const tracks = new Map<string, Position[]>();
  for (const { stops, patternGeometry } of patterns) {
    const path = patternGeometry?.points
      ? decodePolyline(patternGeometry.points)
      : [];
    // The stops are in the order of the path: never look back
    let cut = 0;
    let previous: { gtfsId: string; position: Position; cut: number } | null =
      null;
    for (const { gtfsId, lat, lon } of stops) {
      if (lat === null || lon === null) {
        previous = null;
        continue;
      }
      const position: Position = [lon, lat];
      cut = nearestPoint(path, position, cut);
      if (previous) {
        const track = path.slice(previous.cut, cut + 1);
        tracks.set(
          trackKey(previous.gtfsId, gtfsId),
          track.length >= 2 ? track : [previous.position, position],
        );
      }
      previous = { gtfsId, position, cut };
    }
  }
  return tracks;
}

/** Index of the point of the path closest to the stop, from `start` on. */
function nearestPoint(path: Position[], stop: Position, start: number): number {
  const shrink = Math.cos((stop[1] * Math.PI) / 180);
  let nearest = start;
  let least = Infinity;
  for (let i = start; i < path.length; i++) {
    const distance = Math.hypot(
      (path[i][0] - stop[0]) * shrink,
      path[i][1] - stop[1],
    );
    if (distance < least) {
      least = distance;
      nearest = i;
    }
  }
  return nearest;
}
