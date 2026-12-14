import type { RouteResponseDto } from '../dto/route-response.dto';
import type { StretchResponseDto } from '../dto/stretch-response.dto';
import { StretchMode } from '../enums/stretch-mode.enum';
import { keyStopId, KeyStopRole, keyStopsOf } from './key-stops.helper';

const place = (lon: number, lat: number) => ({
  name: null,
  stopId: null,
  stationId: null,
  point: {
    type: 'Point' as const,
    coordinates: [lon, lat] as [number, number],
  },
});

/** A stretch from (x, x) to (x + 1, x + 1). */
const stretch = (mode: StretchMode, x: number) =>
  ({ mode, from: place(x, x), to: place(x + 1, x + 1) }) as StretchResponseDto;

const routeOf = (...modes: StretchMode[]) =>
  ({
    stretches: modes.map((mode, i) => stretch(mode, i)),
  }) as RouteResponseDto;

const { WALK, PUBLIC_TRANSPORT, BIKE_SHARE, CAR } = StretchMode;

describe('keyStopsOf', () => {
  it('has no key stops without public transport', () => {
    expect(keyStopsOf(routeOf(WALK))).toEqual([]);
    expect(keyStopsOf(routeOf(CAR))).toEqual([]);
    expect(keyStopsOf(routeOf(WALK, BIKE_SHARE, WALK))).toEqual([]);
  });

  it('boards and alights a single vehicle', () => {
    expect(keyStopsOf(routeOf(WALK, PUBLIC_TRANSPORT, WALK))).toEqual([
      {
        role: KeyStopRole.BOARD,
        longitude: 1,
        latitude: 1,
        boardingStretch: 1,
        alightingStretch: null,
      },
      {
        role: KeyStopRole.ALIGHT,
        longitude: 2,
        latitude: 2,
        boardingStretch: null,
        alightingStretch: 1,
      },
    ]);
  });

  it('counts a transfer with a walk in between as one place', () => {
    const stops = keyStopsOf(
      routeOf(WALK, PUBLIC_TRANSPORT, WALK, PUBLIC_TRANSPORT, WALK),
    );
    expect(stops.map((s) => s.role)).toEqual([
      KeyStopRole.BOARD,
      KeyStopRole.TRANSFER,
      KeyStopRole.ALIGHT,
    ]);
    // Where the user gets off the first vehicle
    expect(stops[1]).toEqual({
      role: KeyStopRole.TRANSFER,
      longitude: 2,
      latitude: 2,
      alightingStretch: 1,
      boardingStretch: 3,
    });
  });

  it('has one transfer per change', () => {
    const stops = keyStopsOf(
      routeOf(PUBLIC_TRANSPORT, PUBLIC_TRANSPORT, PUBLIC_TRANSPORT),
    );
    expect(
      stops.map((s) => [s.role, s.alightingStretch, s.boardingStretch]),
    ).toEqual([
      [KeyStopRole.BOARD, null, 0],
      [KeyStopRole.TRANSFER, 0, 1],
      [KeyStopRole.TRANSFER, 1, 2],
      [KeyStopRole.ALIGHT, 2, null],
    ]);
  });

  it('ignores walking and bike stretches between vehicles', () => {
    const stops = keyStopsOf(
      routeOf(BIKE_SHARE, PUBLIC_TRANSPORT, WALK, BIKE_SHARE, PUBLIC_TRANSPORT),
    );
    expect(stops.map((s) => s.role)).toEqual([
      KeyStopRole.BOARD,
      KeyStopRole.TRANSFER,
      KeyStopRole.ALIGHT,
    ]);
    expect(stops[1].boardingStretch).toBe(4);
  });
});

describe('keyStopId', () => {
  it('names the route, the role and the position', () => {
    const [board, transfer] = keyStopsOf(
      routeOf(PUBLIC_TRANSPORT, PUBLIC_TRANSPORT),
    );
    expect(keyStopId(0, board, 0)).toBe('it0_board_0');
    expect(keyStopId(3, transfer, 1)).toBe('it3_transfer_1');
  });
});
