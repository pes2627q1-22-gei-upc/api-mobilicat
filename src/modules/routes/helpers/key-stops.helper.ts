import type { RouteResponseDto } from '../dto/route-response.dto';
import { StretchMode } from '../enums/stretch-mode.enum';

/** Why a stop matters to the user. */
export enum KeyStopRole {
  /** Where the user gets on the first vehicle. */
  BOARD = 'BOARD',
  /** Where the user leaves a vehicle to take the next one. */
  TRANSFER = 'TRANSFER',
  /** Where the user gets off the last vehicle. */
  ALIGHT = 'ALIGHT',
}

/** A stop of a route where crowds slow the user down. */
export interface KeyStop {
  role: KeyStopRole;
  latitude: number;
  longitude: number;
  /** Index in `stretches` of the stretch that leaves from it, if any. */
  boardingStretch: number | null;
  /** Index in `stretches` of the stretch that arrives at it, if any. */
  alightingStretch: number | null;
}

/**
 * The key stops of a route, in order: the boarding stop of the first public
 * transport stretch, one TRANSFER per change (at the stop where the user
 * gets off, which is near the next boarding stop), and the alighting stop
 * of the last one. Walking and bike stretches are not key stops; a route
 * without public transport has none.
 */
export function keyStopsOf(route: RouteResponseDto): KeyStop[] {
  const transit = route.stretches.flatMap((stretch, index) =>
    stretch.mode === StretchMode.PUBLIC_TRANSPORT ? [index] : [],
  );
  if (transit.length === 0) return [];

  const at = (
    role: KeyStopRole,
    [longitude, latitude]: [number, number],
    alightingStretch: number | null,
    boardingStretch: number | null,
  ): KeyStop => ({
    role,
    latitude,
    longitude,
    boardingStretch,
    alightingStretch,
  });

  const first = transit[0];
  const last = transit[transit.length - 1];
  const stops = [
    at(
      KeyStopRole.BOARD,
      route.stretches[first].from.point.coordinates,
      null,
      first,
    ),
  ];
  for (let k = 0; k < transit.length - 1; k++) {
    stops.push(
      at(
        KeyStopRole.TRANSFER,
        route.stretches[transit[k]].to.point.coordinates,
        transit[k],
        transit[k + 1],
      ),
    );
  }
  stops.push(
    at(
      KeyStopRole.ALIGHT,
      route.stretches[last].to.point.coordinates,
      last,
      null,
    ),
  );
  return stops;
}

/** Id of a key stop in the request to AProp!, e.g. `it0_transfer_1`. */
export function keyStopId(
  routeIndex: number,
  stop: KeyStop,
  stopIndex: number,
): string {
  return `it${routeIndex}_${stop.role.toLowerCase()}_${stopIndex}`;
}
