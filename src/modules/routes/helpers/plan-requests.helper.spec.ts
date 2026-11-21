import { plainToInstance } from 'class-transformer';
import { RoutesQueryDto } from '../dto/routes-query.dto';
import { StretchMode } from '../enums/stretch-mode.enum';
import { buildPlanSearches, PLAN_CANDIDATES } from './plan-requests.helper';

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
