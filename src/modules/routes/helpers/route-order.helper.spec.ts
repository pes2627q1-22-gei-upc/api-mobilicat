import { TimePreference } from '../../../database/enums';
import type { RouteResponseDto } from '../dto/route-response.dto';
import type { StretchResponseDto } from '../dto/stretch-response.dto';
import { RoutingPreference } from '../enums/routing-preference.enum';
import { StretchMode } from '../enums/stretch-mode.enum';
import {
  comparePreference,
  compareRoutes,
  usesOnly,
} from './route-order.helper';

const route = (
  name: string,
  overrides: Partial<RouteResponseDto> = {},
  modes: StretchMode[] = [StretchMode.WALK],
): RouteResponseDto & { name: string } => ({
  name,
  startTime: '2026-11-19T15:00:00Z',
  endTime: '2026-11-19T15:30:00Z',
  durationSeconds: 1800,
  distanceMeters: 1000,
  walkDistanceMeters: 100,
  transfers: 0,
  reliability: null,
  stretches: modes.map((mode) => ({ mode }) as StretchResponseDto),
  ...overrides,
});

const namesOf = (routes: { name: string }[]) => routes.map((r) => r.name);

describe('compareRoutes', () => {
  it('puts the earliest arrival first with DEPART_AT', () => {
    const routes = [
      route('late', { endTime: '2026-11-19T15:40:00Z' }),
      route('early', { endTime: '2026-11-19T15:20:00Z' }),
    ];
    expect(
      namesOf(routes.sort(compareRoutes(TimePreference.DEPART_AT))),
    ).toEqual(['early', 'late']);
  });

  it('puts the latest departure first with ARRIVE_BY', () => {
    const routes = [
      route('early', { startTime: '2026-11-19T14:40:00Z' }),
      route('late', { startTime: '2026-11-19T14:50:00Z' }),
    ];
    expect(
      namesOf(routes.sort(compareRoutes(TimePreference.ARRIVE_BY))),
    ).toEqual(['late', 'early']);
  });

  it('breaks ties by transfers, then by walking', () => {
    const routes = [
      route('two transfers', { transfers: 2 }),
      route('more walking', { transfers: 1, walkDistanceMeters: 500 }),
      route('less walking', { transfers: 1, walkDistanceMeters: 200 }),
    ];
    expect(
      namesOf(routes.sort(compareRoutes(TimePreference.DEPART_AT))),
    ).toEqual(['less walking', 'more walking', 'two transfers']);
  });

  it('adds the congestion penalty to the arrival only to sort (DEPART_AT)', () => {
    // A: 30 min with a crowded transfer (4.5 min) -> 34.5; B: 33 min
    const a = route('A', { endTime: '2026-11-19T15:30:00Z' });
    const b = route('B', { endTime: '2026-11-19T15:33:00Z' });
    const penalties = new Map<RouteResponseDto, number>([[a, 4.5]]);
    const sorted = [a, b].sort(
      compareRoutes(TimePreference.DEPART_AT, (r) => penalties.get(r) ?? 0),
    );
    expect(namesOf(sorted)).toEqual(['B', 'A']);
    expect(a.endTime).toBe('2026-11-19T15:30:00Z');
  });

  it('takes the penalty from the departure with ARRIVE_BY', () => {
    const a = route('A', { startTime: '2026-11-19T14:50:00Z' });
    const b = route('B', { startTime: '2026-11-19T14:47:00Z' });
    const penalties = new Map<RouteResponseDto, number>([[a, 4.5]]);
    const sorted = [a, b].sort(
      compareRoutes(TimePreference.ARRIVE_BY, (r) => penalties.get(r) ?? 0),
    );
    expect(namesOf(sorted)).toEqual(['B', 'A']);
  });

  it('keeps the order when the penalty is not enough', () => {
    const a = route('A', { endTime: '2026-11-19T15:30:00Z' });
    const b = route('B', { endTime: '2026-11-19T15:40:00Z' });
    const sorted = [a, b].sort(
      compareRoutes(TimePreference.DEPART_AT, (r) => (r === a ? 9 : 0)),
    );
    expect(namesOf(sorted)).toEqual(['A', 'B']);
  });
});

describe('usesOnly', () => {
  const walk = route('walk');
  const transit = route('transit', {}, [
    StretchMode.WALK,
    StretchMode.PUBLIC_TRANSPORT,
  ]);
  const bikeShare = route('bike share', {}, [
    StretchMode.WALK,
    StretchMode.BIKE_SHARE,
    StretchMode.WALK,
  ]);

  it('needs WALK for a route on foot only', () => {
    expect(usesOnly(walk, [StretchMode.WALK])).toBe(true);
    expect(usesOnly(walk, [StretchMode.PUBLIC_TRANSPORT])).toBe(false);
  });

  it('allows walking to and from the other modes', () => {
    expect(usesOnly(transit, [StretchMode.PUBLIC_TRANSPORT])).toBe(true);
    expect(usesOnly(bikeShare, [StretchMode.BIKE_SHARE])).toBe(true);
    expect(usesOnly(bikeShare, [StretchMode.PUBLIC_TRANSPORT])).toBe(false);
  });
});

describe('comparePreference', () => {
  const sorted = (
    routes: (RouteResponseDto & { name: string })[],
    preference: RoutingPreference,
    time = TimePreference.DEPART_AT,
  ) =>
    namesOf(
      [...routes].sort(compareRoutes(time)).sort(comparePreference(preference)),
    );

  const routes = [
    route('direct, late', {
      endTime: '2026-11-19T15:50:00Z',
      transfers: 0,
      walkDistanceMeters: 900,
    }),
    route('fastest', {
      endTime: '2026-11-19T15:20:00Z',
      transfers: 2,
      walkDistanceMeters: 600,
    }),
    route('direct, early', {
      endTime: '2026-11-19T15:40:00Z',
      transfers: 0,
      walkDistanceMeters: 1200,
    }),
    route('little walking', {
      endTime: '2026-11-19T15:55:00Z',
      transfers: 3,
      walkDistanceMeters: 150,
    }),
  ];

  it('keeps the order by time with FASTEST', () => {
    expect(sorted(routes, RoutingPreference.FASTEST)).toEqual([
      'fastest',
      'direct, early',
      'direct, late',
      'little walking',
    ]);
  });

  it('puts the fewest transfers first, then the earliest arrival', () => {
    expect(sorted(routes, RoutingPreference.FEWEST_TRANSFERS)).toEqual([
      'direct, early',
      'direct, late',
      'fastest',
      'little walking',
    ]);
  });

  it('puts the least walking first', () => {
    expect(sorted(routes, RoutingPreference.LESS_WALKING)).toEqual([
      'little walking',
      'fastest',
      'direct, late',
      'direct, early',
    ]);
  });

  it('breaks the ties by the latest departure with ARRIVE_BY', () => {
    const ties = [
      route('early', { startTime: '2026-11-19T14:40:00Z' }),
      route('late', { startTime: '2026-11-19T14:50:00Z' }),
    ];
    for (const preference of Object.values(RoutingPreference)) {
      expect(sorted(ties, preference, TimePreference.ARRIVE_BY)).toEqual([
        'late',
        'early',
      ]);
    }
  });
});
