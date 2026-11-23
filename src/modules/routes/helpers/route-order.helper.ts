import { TimePreference } from '../../../database/enums';
import type { RouteResponseDto } from '../dto/route-response.dto';
import { StretchMode } from '../enums/stretch-mode.enum';

/**
 * Our order, not OTP's (which puts street only routes first and breaks ties
 * by generalized cost): earliest arrival with DEPART_AT, latest departure
 * with ARRIVE_BY; then fewer transfers, then less walking.
 */
export function compareRoutes(
  timePreference: TimePreference,
): (a: RouteResponseDto, b: RouteResponseDto) => number {
  const byTime =
    timePreference === TimePreference.ARRIVE_BY
      ? (a: RouteResponseDto, b: RouteResponseDto) =>
          Date.parse(b.startTime) - Date.parse(a.startTime)
      : (a: RouteResponseDto, b: RouteResponseDto) =>
          Date.parse(a.endTime) - Date.parse(b.endTime);
  return (a, b) =>
    byTime(a, b) ||
    a.transfers - b.transfers ||
    a.walkDistanceMeters - b.walkDistanceMeters;
}

/**
 * Whether a route only uses the requested modes. Walking to a stop or a
 * docking station is always allowed, but a route on foot only needs WALK.
 */
export function usesOnly(
  route: RouteResponseDto,
  modes: readonly StretchMode[],
): boolean {
  const used = new Set(route.stretches.map((stretch) => stretch.mode));
  used.delete(StretchMode.WALK);
  if (used.size === 0) return modes.includes(StretchMode.WALK);
  return [...used].every((mode) => modes.includes(mode));
}
