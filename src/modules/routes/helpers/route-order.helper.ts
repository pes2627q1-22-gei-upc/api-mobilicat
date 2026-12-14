import { TimePreference } from '../../../database/enums';
import type { RouteResponseDto } from '../dto/route-response.dto';
import { RoutingPreference } from '../enums/routing-preference.enum';
import { StretchMode } from '../enums/stretch-mode.enum';

/**
 * Our order, not OTP's (which puts street only routes first and breaks ties
 * by generalized cost): earliest arrival with DEPART_AT, latest departure
 * with ARRIVE_BY; then fewer transfers, then less walking.
 *
 * `penaltyMinOf` adds minutes to a route only to sort it (crowds at its key
 * stops): its arrival counts as later with DEPART_AT and its departure as
 * earlier with ARRIVE_BY. The times of the route do not change.
 */
export function compareRoutes(
  timePreference: TimePreference,
  penaltyMinOf: (route: RouteResponseDto) => number = () => 0,
): (a: RouteResponseDto, b: RouteResponseDto) => number {
  const penalty = (route: RouteResponseDto) => penaltyMinOf(route) * 60_000;
  const byTime =
    timePreference === TimePreference.ARRIVE_BY
      ? (a: RouteResponseDto, b: RouteResponseDto) =>
          Date.parse(b.startTime) -
          penalty(b) -
          (Date.parse(a.startTime) - penalty(a))
      : (a: RouteResponseDto, b: RouteResponseDto) =>
          Date.parse(a.endTime) +
          penalty(a) -
          (Date.parse(b.endTime) + penalty(b));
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

/**
 * What the user asked for: fewest transfers or least walking first. Sort with
 * it after `compareRoutes`: sorting is stable, so that order breaks the ties
 * and is the whole order with FASTEST.
 */
export function comparePreference(
  routingPreference: RoutingPreference,
): (a: RouteResponseDto, b: RouteResponseDto) => number {
  switch (routingPreference) {
    case RoutingPreference.FEWEST_TRANSFERS:
      return (a, b) => a.transfers - b.transfers;
    case RoutingPreference.LESS_WALKING:
      return (a, b) => a.walkDistanceMeters - b.walkDistanceMeters;
    case RoutingPreference.FASTEST:
      return () => 0;
  }
}
