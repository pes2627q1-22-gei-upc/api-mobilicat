import { TimePreference } from '../../../database/enums';
import type { RouteResponseDto } from '../dto/route-response.dto';
import type { StretchResponseDto } from '../dto/stretch-response.dto';
import { StretchMode } from '../enums/stretch-mode.enum';
import { compareRoutes, usesOnly } from './route-order.helper';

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
