import type { RouteResponseDto } from '../../routes/dto/route-response.dto';
import type {
  StretchResponseDto,
  TransitStretchResponseDto,
} from '../../routes/dto/stretch-response.dto';
import { StretchMode } from '../../routes/enums/stretch-mode.enum';
import { SAFETY_MARGIN_SECONDS } from '../departure-advice.constants';
import type { DepartureAdviceResponseDto } from '../dto/departure-advice-response.dto';

const isTransit = (
  stretch: StretchResponseDto,
): stretch is TransitStretchResponseDto =>
  stretch.mode === StretchMode.PUBLIC_TRANSPORT;

/** ISO 8601 in UTC without milliseconds, like the times of /routes. */
export const toIsoSeconds = (ms: number): string =>
  new Date(ms).toISOString().replace('.000Z', 'Z');

/**
 * When to leave to catch the first vehicle of the route: its departure, live
 * if there is live data, minus the walk to the stop and a margin. Without
 * time for the margin, now. Null if the route has no public transport or the
 * user can no longer get to the stop in time.
 */
export function departureAdviceOf(
  route: RouteResponseDto,
  now: number,
): DepartureAdviceResponseDto | null {
  const index = route.stretches.findIndex(isTransit);
  if (index === -1) return null;
  const vehicle = route.stretches[index] as TransitStretchResponseDto;

  const walk = route.stretches.slice(0, index);
  const walkSeconds = walk.reduce((sum, s) => sum + s.durationSeconds, 0);
  const latest = Date.parse(vehicle.startTime) - walkSeconds * 1000;
  if (latest < now) return null;

  return {
    leaveAt: toIsoSeconds(Math.max(now, latest - SAFETY_MARGIN_SECONDS * 1000)),
    walkSeconds,
    walkDistanceMeters: walk.reduce((sum, s) => sum + s.distanceMeters, 0),
    departureTime: vehicle.startTime,
    scheduledDepartureTime: vehicle.scheduledStartTime,
    arrivalTime: route.endTime,
    stop: vehicle.from,
    transitMode: vehicle.transitMode,
    agencyId: vehicle.agencyId,
    routeId: vehicle.routeId,
    lineShortName: vehicle.lineShortName,
    lineLongName: vehicle.lineLongName,
    color: vehicle.color,
    textColor: vehicle.textColor,
    headsign: vehicle.headsign,
    realtime: vehicle.realtime,
    expectedDelay: vehicle.expectedDelay,
  };
}

/**
 * The next departures, the first to leave for first. Routes that start with
 * the same vehicle are one departure: the one that arrives earliest.
 */
export function nextDepartures(
  routes: readonly RouteResponseDto[],
  now: number,
  limit: number,
): DepartureAdviceResponseDto[] {
  const byVehicle = new Map<string, DepartureAdviceResponseDto>();
  for (const route of routes) {
    const advice = departureAdviceOf(route, now);
    if (!advice) continue;
    const key = [
      advice.routeId ?? advice.lineShortName ?? advice.lineLongName,
      advice.headsign,
      advice.stop.stopId ?? advice.stop.name,
      advice.scheduledDepartureTime,
    ].join('|');
    const same = byVehicle.get(key);
    if (
      !same ||
      Date.parse(advice.arrivalTime) < Date.parse(same.arrivalTime)
    ) {
      byVehicle.set(key, advice);
    }
  }
  return [...byVehicle.values()]
    .sort(
      (a, b) =>
        Date.parse(a.leaveAt) - Date.parse(b.leaveAt) ||
        Date.parse(a.arrivalTime) - Date.parse(b.arrivalTime),
    )
    .slice(0, limit);
}
