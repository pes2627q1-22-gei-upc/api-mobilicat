import { plainToInstance } from 'class-transformer';
import { ROUTE_TYPE_BY_MODE } from '../../otp/otp-transit-mode.helper';
import { RoutesQueryDto } from '../dto/routes-query.dto';
import { StretchMode } from '../enums/stretch-mode.enum';
import {
  buildPlanSearches,
  FEWEST_TRANSFERS_COST,
  LESS_WALKING_RELUCTANCE,
  OTP_TRANSIT_MODES,
  PLAN_CANDIDATES,
  PREFERENCE_PLAN_CANDIDATES,
} from './plan-requests.helper';

const NOW = new Date('2026-11-19T15:00:00Z');

const searchesOf = (query: Record<string, unknown>) =>
  buildPlanSearches(
    plainToInstance(RoutesQueryDto, {
      from: '41.3851,2.1734',
      to: '41.4036,2.1744',
      ...query,
    }),
    NOW,
  );

describe('buildPlanSearches', () => {
  it('plans walking and public transport by default, from now', () => {
    expect(searchesOf({})).toEqual([
      {
        request: {
          origin: { lat: 41.3851, lon: 2.1734 },
          destination: { lat: 41.4036, lon: 2.1744 },
          dateTime: { earliestDeparture: '2026-11-19T15:00:00.000Z' },
          first: PLAN_CANDIDATES,
          modes: {
            direct: ['WALK'],
            transit: {
              access: ['WALK'],
              egress: ['WALK'],
              transfer: ['WALK'],
            },
          },
        },
      },
    ]);
  });

  it('reads time as the latest arrival with ARRIVE_BY', () => {
    const [search] = searchesOf({
      time: '2026-11-12T08:30:00+01:00',
      timePreference: 'ARRIVE_BY',
    });
    expect(search.request.dateTime).toEqual({
      latestArrival: '2026-11-12T07:30:00.000Z',
    });
  });

  it('adds shared bikes to the street parts, always with walking', () => {
    const [search] = searchesOf({ modes: 'PUBLIC_TRANSPORT,BIKE_SHARE' });
    expect(search.request.modes).toEqual({
      direct: ['WALK', 'BICYCLE_RENTAL'],
      transit: {
        access: ['WALK', 'BICYCLE_RENTAL'],
        egress: ['WALK', 'BICYCLE_RENTAL'],
        transfer: ['WALK'],
      },
    });
  });

  it('plans only public transport without WALK', () => {
    const [search] = searchesOf({ modes: 'PUBLIC_TRANSPORT' });
    expect(search.request.modes).toMatchObject({ transitOnly: true });
    expect(search.request.modes.direct).toBeUndefined();
  });

  it('plans street modes only without PUBLIC_TRANSPORT', () => {
    const [search] = searchesOf({ modes: 'WALK' });
    expect(search.request.modes).toEqual({
      directOnly: true,
      direct: ['WALK'],
    });
  });

  it('plans CAR and BIKE in searches of their own', () => {
    const searches = searchesOf({ modes: 'CAR,BIKE' });
    expect(searches).toHaveLength(2);
    expect(
      searches.map(({ directMode, request }) => [
        directMode,
        request.modes,
        request.first,
      ]),
    ).toEqual([
      [StretchMode.CAR, { directOnly: true, direct: ['CAR'] }, 1],
      [StretchMode.BIKE, { directOnly: true, direct: ['BICYCLE'] }, 1],
    ]);
  });

  it('plans every mode with three searches', () => {
    const modes = Object.values(StretchMode).join(',');
    expect(searchesOf({ modes }).map((s) => s.directMode)).toEqual([
      undefined,
      StretchMode.CAR,
      StretchMode.BIKE,
    ]);
  });
});

describe('buildPlanSearches with preferences', () => {
  it('sends the same request as before when they are the default', () => {
    const [plain] = searchesOf({});
    const [defaults] = searchesOf({
      routingPreference: 'FASTEST',
      wheelchair: 'false',
    });

    // As JSON, which is what OTP gets: nothing about preferences at all
    expect(JSON.stringify(defaults)).toBe(JSON.stringify(plain));
    expect(Object.keys(JSON.parse(JSON.stringify(plain.request)))).toEqual([
      'origin',
      'destination',
      'dateTime',
      'first',
      'modes',
    ]);
    expect(
      Object.keys(JSON.parse(JSON.stringify(plain.request.modes.transit))),
    ).toEqual(['access', 'egress', 'transfer']);
  });

  it('makes transfers expensive with FEWEST_TRANSFERS', () => {
    const [{ request }] = searchesOf({ routingPreference: 'FEWEST_TRANSFERS' });
    expect(request.preferences).toEqual({
      transit: { transfer: { cost: FEWEST_TRANSFERS_COST } },
    });
    expect(request.first).toBe(PREFERENCE_PLAN_CANDIDATES);
  });

  it('makes walking expensive with LESS_WALKING', () => {
    const [{ request }] = searchesOf({ routingPreference: 'LESS_WALKING' });
    expect(request.preferences).toEqual({
      street: { walk: { reluctance: LESS_WALKING_RELUCTANCE } },
    });
    expect(request.first).toBe(PREFERENCE_PLAN_CANDIDATES);
  });

  it('asks for wheelchair accessibility', () => {
    const [{ request }] = searchesOf({ wheelchair: 'true' });
    expect(request.preferences).toEqual({
      accessibility: { wheelchair: { enabled: true } },
    });
    expect(request.first).toBe(PLAN_CANDIDATES);
  });

  it('limits the public transport to transitModes', () => {
    const [{ request }] = searchesOf({ transitModes: 'SUBWAY,BUS' });
    expect(request.modes).toEqual({
      direct: ['WALK'],
      transit: {
        access: ['WALK'],
        egress: ['WALK'],
        transfer: ['WALK'],
        transit: [
          { mode: 'SUBWAY' },
          { mode: 'BUS' },
          { mode: 'COACH' },
          { mode: 'TROLLEYBUS' },
        ],
      },
    });
    expect(request.preferences).toBeUndefined();
  });

  it('covers every mode we can show with all the transitModes', () => {
    expect(Object.values(OTP_TRANSIT_MODES).flat().sort()).toEqual(
      Object.keys(ROUTE_TYPE_BY_MODE).sort(),
    );
  });

  it('combines the preferences', () => {
    const [{ request }] = searchesOf({
      routingPreference: 'LESS_WALKING',
      transitModes: 'FERRY',
      wheelchair: 'true',
    });
    expect(request).toMatchObject({
      preferences: {
        street: { walk: { reluctance: LESS_WALKING_RELUCTANCE } },
        accessibility: { wheelchair: { enabled: true } },
      },
      modes: { transit: { transit: [{ mode: 'FERRY' }] } },
    });
  });

  it('ignores transitModes without PUBLIC_TRANSPORT', () => {
    const [{ request }] = searchesOf({ modes: 'WALK', transitModes: 'BUS' });
    expect(request.modes).toEqual({ directOnly: true, direct: ['WALK'] });
  });

  it('does not change the CAR and BIKE searches', () => {
    const modes = 'PUBLIC_TRANSPORT,CAR,BIKE';
    const [, ...plain] = searchesOf({ modes });
    const [, ...preferred] = searchesOf({
      modes,
      routingPreference: 'FEWEST_TRANSFERS',
      transitModes: 'BUS',
      wheelchair: 'true',
    });
    expect(preferred).toHaveLength(2);
    expect(preferred).toEqual(plain);
  });
});
