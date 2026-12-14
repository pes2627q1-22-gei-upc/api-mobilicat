import { ServiceUnavailableException } from '@nestjs/common';
import type { TripRecord } from '../../database/entities/user/trip-record.entity';
import {
  TFrequentPlace,
  TimePreference,
  TTripKind,
} from '../../database/enums';
import { StretchMode } from '../routes/enums/stretch-mode.enum';
import type { RoutesService } from '../routes/routes.service';
import type { TripHistoryService } from '../trip-history/trip-history.service';
import { RecommendationsService } from './recommendations.service';

const trip = (plannedAt: string, change: Partial<TripRecord> = {}) =>
  ({
    kind: TTripKind.SEARCHED,
    originName: 'Casa',
    originLat: 41.387,
    originLon: 2.17,
    destinationName: 'Feina',
    destinationType: TFrequentPlace.WORK,
    destinationLat: 41.4,
    destinationLon: 2.19,
    timeMode: TimePreference.DEPART_AT,
    plannedAt: new Date(plannedAt),
    createdAt: new Date(plannedAt),
    ...change,
  }) as TripRecord;

// Three Mondays at 08:30 in Madrid
const mondays = (change?: Partial<TripRecord>) =>
  ['2026-12-07', '2026-11-30', '2026-11-23'].map((day) =>
    trip(`${day}T07:30:00Z`, change),
  );

const walk = { mode: StretchMode.WALK, startTime: '2026-12-14T07:32:00Z' };
const route = {
  startTime: '2026-12-14T07:32:00Z',
  stretches: [
    walk,
    {
      mode: StretchMode.PUBLIC_TRANSPORT,
      startTime: '2026-12-14T07:38:00Z',
      lineShortName: 'L3',
      lineLongName: 'Zona Universitària - Trinitat Nova',
      color: '#1CA64D',
      textColor: '#FFFFFF',
      from: { name: 'Catalunya' },
    },
  ],
};

describe('RecommendationsService', () => {
  const history = { isAllowed: jest.fn(), findAll: jest.fn() };
  const routes = { plan: jest.fn() };
  const service = new RecommendationsService(
    history as unknown as TripHistoryService,
    routes as unknown as RoutesService,
  );
  const findAt = async (now: string) => {
    jest.setSystemTime(new Date(now));
    return (await service.find('marta')).recommendations;
  };

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers();
    history.isAllowed.mockResolvedValue(true);
    history.findAll.mockResolvedValue(mondays());
    routes.plan.mockResolvedValue({ routes: [route] });
  });

  afterEach(() => jest.useRealTimers());

  it('recommends the usual trip with the departure to take', async () => {
    expect(await findAt('2026-12-14T07:20:00Z')).toEqual([
      {
        id: expect.any(String) as string,
        origin: { name: 'Casa', lat: 41.387, lon: 2.17 },
        destination: { name: 'Feina', type: 'work', lat: 41.4, lon: 2.19 },
        pattern: {
          weekdays: ['monday'],
          time: '08:30',
          timeMode: 'DEPART_AT',
          timesSeen: 3,
          confidence: 1,
        },
        suggestion: {
          leaveAt: '2026-12-14T07:32:00Z',
          vehicleDeparture: '2026-12-14T07:38:00Z',
          line: { shortName: 'L3', color: '#1CA64D', textColor: '#FFFFFF' },
          stopName: 'Catalunya',
        },
      },
    ]);
    expect(routes.plan).toHaveBeenCalledWith(
      expect.objectContaining({
        from: { lat: 41.387, lon: 2.17 },
        to: { lat: 41.4, lon: 2.19 },
        time: '2026-12-14T07:30:00.000Z',
        timePreference: 'DEPART_AT',
      }),
    );
  });

  it('looks for departures from now on when the user is late', async () => {
    await findAt('2026-12-14T07:45:00Z');

    expect(routes.plan).toHaveBeenCalledWith(
      expect.objectContaining({ time: '2026-12-14T07:45:00.000Z' }),
    );
  });

  it.each([
    ['more than an hour before', '2026-12-14T06:29:00Z', 0],
    ['an hour before', '2026-12-14T06:30:00Z', 1],
    ['half an hour late', '2026-12-14T08:00:00Z', 1],
    ['later', '2026-12-14T08:01:00Z', 0],
    ['another weekday', '2026-12-15T07:20:00Z', 0],
  ])('%s, it returns the right ones', async (_, now, count) => {
    expect(await findAt(now)).toHaveLength(count);
  });

  it('with an arrival time, appears two hours before and not after', async () => {
    history.findAll.mockResolvedValue(
      mondays({ timeMode: TimePreference.ARRIVE_BY }),
    );

    expect(await findAt('2026-12-14T05:30:00Z')).toHaveLength(1);
    expect(routes.plan).toHaveBeenCalledWith(
      expect.objectContaining({
        time: '2026-12-14T07:30:00.000Z',
        timePreference: 'ARRIVE_BY',
      }),
    );
    expect(await findAt('2026-12-14T07:31:00Z')).toEqual([]);
  });

  it('returns nothing with the recommendations off', async () => {
    history.isAllowed.mockResolvedValue(false);

    expect(await findAt('2026-12-14T07:20:00Z')).toEqual([]);
    expect(history.findAll).not.toHaveBeenCalled();
  });

  it('leaves out the trip the user has just started', async () => {
    history.findAll.mockResolvedValue([
      trip('2026-12-14T07:15:00Z', { kind: TTripKind.STARTED }),
      ...mondays(),
    ]);

    expect(await findAt('2026-12-14T07:20:00Z')).toEqual([]);
  });

  it('returns once a trip searched by its departure and its arrival', async () => {
    history.findAll.mockResolvedValue([
      ...mondays(),
      ...mondays({ timeMode: TimePreference.ARRIVE_BY }),
    ]);

    expect(await findAt('2026-12-14T07:20:00Z')).toHaveLength(1);
  });

  it('has no line when it is better to walk', async () => {
    routes.plan.mockResolvedValue({
      routes: [{ startTime: walk.startTime, stretches: [walk] }],
    });

    const [recommendation] = await findAt('2026-12-14T07:20:00Z');
    expect(recommendation.suggestion).toEqual({
      leaveAt: walk.startTime,
      vehicleDeparture: null,
      line: null,
      stopName: null,
    });
  });

  it('keeps the trip without a departure to propose', async () => {
    routes.plan.mockResolvedValueOnce({ routes: [] });
    expect((await findAt('2026-12-14T07:20:00Z'))[0].suggestion).toBeNull();

    // Already gone
    routes.plan.mockResolvedValueOnce({ routes: [route] });
    expect((await findAt('2026-12-14T07:35:00Z'))[0].suggestion).toBeNull();

    routes.plan.mockRejectedValueOnce(new ServiceUnavailableException());
    expect((await findAt('2026-12-14T07:20:00Z'))[0].suggestion).toBeNull();
  });
});
