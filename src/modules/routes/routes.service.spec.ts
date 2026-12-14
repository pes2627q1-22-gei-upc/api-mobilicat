import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { plainToInstance } from 'class-transformer';
import { Incident } from '../../database/entities/community/incident.entity';
import { TDataSource, TIncidentValidation } from '../../database/enums';
import type {
  OtpLeg,
  OtpPlanRequest,
} from '../otp/interfaces/otp-plan.interface';
import { DelayPredictionService } from '../delays/delay-prediction.service';
import { DelayBasis } from '../delays/enums/delay-basis.enum';
import { ApropClient } from '../aprop/aprop.client';
import { CongestionLevel } from '../aprop/enums/congestion-level.enum';
import type { CongestionLocation } from '../aprop/interfaces/congestion.interface';
import { OtpService } from '../otp/otp.service';
import { RoutesQueryDto } from './dto/routes-query.dto';
import type { TransitStretchResponseDto } from './dto/stretch-response.dto';
import { ArrivalLevel, TransferRisk } from './enums/arrival-estimate.enum';
import { ReliabilityFactor, ReliabilityLevel } from './enums/reliability.enum';
import { StretchMode } from './enums/stretch-mode.enum';
import { leg, lookup, METRO_ITINERARY } from './helpers/otp-plan.fixture';
import { RouteCongestionService } from './route-congestion.service';
import { RouteIdsService } from './route-ids.service';
import { PLANNER_UNAVAILABLE, RoutesService } from './routes.service';

const queryOf = (query: Record<string, unknown> = {}) =>
  plainToInstance(RoutesQueryDto, {
    from: '41.3851,2.1734',
    to: '41.4036,2.1744',
    ...query,
  });

/** A walk only itinerary from 16:00 to `end` (local time, +01:00). */
const walkUntil = (end: string, distance = 2000) => ({
  legs: [
    leg({
      distance,
      end: { scheduledTime: `2026-11-19T${end}:00+01:00`, estimated: null },
    }),
  ],
});

const PENALTY_ENV: Record<string, number> = {
  CONGESTION_PENALTY_TRANSFER_MIN: 6,
  CONGESTION_PENALTY_BOARD_MIN: 4,
  CONGESTION_PENALTY_ALIGHT_MIN: 2,
  CONGESTION_PENALTY_MAX_MIN: 10,
};

/** AProp! answering `factor` for every place it is asked about. */
const congestionOf =
  (factor: number, level = CongestionLevel.HIGH) =>
  (locations: CongestionLocation[]) =>
    Promise.resolve(
      new Map(
        locations.map(({ id }) => [id, { factor, level, eventsCount: 3 }]),
      ),
    );

describe('RoutesService', () => {
  let service: RoutesService;
  const planRoutes = jest.fn();
  const resolve = jest.fn();
  const findSamples = jest.fn();
  const findIncidents = jest.fn();
  const isConfigured = jest.fn();
  const estimate = jest.fn();

  beforeEach(async () => {
    planRoutes.mockReset();
    findIncidents.mockReset().mockResolvedValue([]);
    findSamples
      .mockReset()
      .mockImplementation((calls: unknown[]) =>
        Promise.resolve(calls.map(() => null)),
      );
    resolve.mockReset().mockImplementation(() => Promise.resolve(lookup()));
    isConfigured.mockReset().mockReturnValue(true);
    estimate.mockReset().mockResolvedValue(new Map());

    const moduleRef = await Test.createTestingModule({
      providers: [
        RoutesService,
        { provide: OtpService, useValue: { planRoutes } },
        { provide: RouteIdsService, useValue: { resolve } },
        { provide: DelayPredictionService, useValue: { findSamples } },
        {
          provide: getRepositoryToken(Incident),
          useValue: { find: findIncidents },
        },
        RouteCongestionService,
        { provide: ApropClient, useValue: { isConfigured, estimate } },
        {
          provide: ConfigService,
          useValue: { get: (key: string) => PENALTY_ENV[key] },
        },
      ],
    }).compile();
    service = moduleRef.get(RoutesService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('maps the itineraries and resolves every id at once', async () => {
    planRoutes.mockResolvedValue([METRO_ITINERARY]);

    const { routes } = await service.plan(queryOf());

    expect(routes).toHaveLength(1);
    expect(routes[0].stretches.map((s) => s.mode)).toEqual([
      StretchMode.WALK,
      StretchMode.PUBLIC_TRANSPORT,
      StretchMode.WALK,
    ]);
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(resolve.mock.calls[0][0].stops).toEqual(
      new Set(['tmb:1.213', 'tmb:1.216', 'tmb:1.214', 'tmb:1.215']),
    );
  });

  it('sorts again: a slow walk does not go before a quick metro', async () => {
    // OTP puts street only itineraries first
    planRoutes.mockResolvedValue([walkUntil('16:41'), METRO_ITINERARY]);

    const { routes } = await service.plan(queryOf());

    expect(routes.map((r) => r.stretches.length)).toEqual([3, 1]);
  });

  it('merges the door to door searches and applies limit to all', async () => {
    planRoutes.mockImplementation((request: OtpPlanRequest) =>
      Promise.resolve(
        request.modes.direct?.[0] === 'CAR'
          ? [{ legs: [leg({ mode: 'CAR' })] }]
          : [walkUntil('16:50'), METRO_ITINERARY, walkUntil('16:45')],
      ),
    );

    const { routes } = await service.plan(
      queryOf({ modes: 'WALK,PUBLIC_TRANSPORT,CAR', limit: '3' }),
    );

    expect(planRoutes).toHaveBeenCalledTimes(2);
    expect(routes.map((r) => [r.stretches[0].mode, r.endTime])).toEqual([
      [StretchMode.CAR, '2026-11-19T15:05:00Z'],
      [StretchMode.WALK, '2026-11-19T15:32:11Z'],
      [StretchMode.WALK, '2026-11-19T15:45:00Z'],
    ]);
  });

  it('follows routingPreference before cutting to limit', async () => {
    // The metro arrives first, the car walks nothing but arrives last
    planRoutes.mockImplementation((request: OtpPlanRequest) =>
      Promise.resolve(
        request.modes.direct?.[0] === 'CAR'
          ? [
              {
                legs: [
                  leg({
                    mode: 'CAR',
                    end: {
                      scheduledTime: '2026-11-19T17:30:00+01:00',
                      estimated: null,
                    },
                  }),
                ],
              },
            ]
          : [METRO_ITINERARY, walkUntil('16:45')],
      ),
    );
    const modes = 'WALK,PUBLIC_TRANSPORT,CAR';
    const firstMode = async (routingPreference?: string) => {
      const { routes } = await service.plan(
        queryOf({
          modes,
          limit: '1',
          ...(routingPreference ? { routingPreference } : {}),
        }),
      );
      expect(routes).toHaveLength(1);
      return routes[0].stretches.map((stretch) => stretch.mode);
    };

    expect(await firstMode()).toContain(StretchMode.PUBLIC_TRANSPORT);
    expect(await firstMode('LESS_WALKING')).toEqual([StretchMode.CAR]);
  });

  it('drops walk only routes when WALK was not asked for', async () => {
    planRoutes.mockResolvedValue([walkUntil('16:10'), METRO_ITINERARY]);

    const { routes } = await service.plan(
      queryOf({ modes: 'PUBLIC_TRANSPORT' }),
    );

    expect(routes).toHaveLength(1);
    expect(routes[0].transfers).toBe(0);
    expect(routes[0].stretches).toHaveLength(3);
  });

  it('adds the usual delay of the lines without realtime', async () => {
    findSamples.mockResolvedValue([
      { basis: DelayBasis.TIME, delays: [80, 90, 400] },
    ]);
    const [walk, metro] = METRO_ITINERARY.legs as OtpLeg[];
    const scheduled: OtpLeg = {
      ...metro,
      start: { ...metro.start, estimated: null },
      end: { ...metro.end, estimated: null },
    };
    planRoutes.mockResolvedValue([{ legs: [walk, scheduled] }]);

    const { routes } = await service.plan(queryOf());

    const stretch = routes[0].stretches[1] as TransitStretchResponseDto;
    expect(stretch.expectedDelay).toEqual({
      seconds: 90,
      sampleSize: 3,
      basis: DelayBasis.TIME,
    });
    expect(findSamples).toHaveBeenCalledWith([
      expect.objectContaining({
        routeId: stretch.routeId,
        stopId: stretch.from.stopId,
        scheduledAt: new Date(stretch.scheduledStartTime),
      }),
    ]);
  });

  it('adds the reliability of the routes with public transport', async () => {
    findSamples.mockResolvedValue([
      { basis: DelayBasis.TIME, delays: [0, 0, 0, 600] },
    ]);
    planRoutes.mockResolvedValue([METRO_ITINERARY, walkUntil('16:41')]);
    const { routes: plain } = await service.plan(queryOf());
    const metro = plain[0].stretches[1] as TransitStretchResponseDto;
    findIncidents.mockResolvedValue([
      {
        incidentId: 'i1',
        routeId: metro.routeId,
        stopId: null,
        source: TDataSource.OFFICIAL,
        validation: TIncidentValidation.UNCONFIRMED,
        startsAt: new Date(metro.startTime),
        endsAt: null,
      },
    ]);

    const { routes } = await service.plan(queryOf());

    expect(routes[0].reliability).toMatchObject({
      score: 55,
      level: ReliabilityLevel.MEDIUM,
    });
    expect(routes[0].reliability?.factors).toEqual(
      expect.arrayContaining([
        { factor: ReliabilityFactor.PUNCTUALITY, value: 75, penalty: 10 },
        // The alert of the fixture (20) and the incident (15)
        { factor: ReliabilityFactor.INCIDENTS, value: 2, penalty: 35 },
      ]),
    );
    // It is live: the history does not change its times
    expect(metro.realtime).toBe(true);
    expect(metro.expectedDelay).toBeNull();
    expect(routes[1].reliability).toBeNull();
  });

  it('says if each route arrives by targetArrival', async () => {
    findSamples.mockResolvedValue([
      { basis: DelayBasis.TIME, delays: [60, 60, 60] },
    ]);
    const [walk, metro, end] = METRO_ITINERARY.legs as OtpLeg[];
    const scheduled: OtpLeg = {
      ...metro,
      start: { ...metro.start, estimated: null },
      end: { ...metro.end, estimated: null },
    };
    planRoutes.mockResolvedValue([
      { legs: [walk, scheduled, end] },
      walkUntil('16:41'),
    ]);

    const { routes } = await service.plan(
      queryOf({ targetArrival: '2026-11-19T16:40:00+01:00' }),
    );

    const lastRide = routes[0].stretches[1];
    const lastWalk = routes[0].stretches[2];
    // The usual delay (60 s) is already in it
    expect(Date.parse(routes[0].arrivalEstimate!.estimatedArrival)).toBe(
      Math.max(
        Date.parse(lastRide.endTime) + 60_000,
        Date.parse(lastWalk.startTime),
      ) +
        lastWalk.durationSeconds * 1000,
    );
    expect(routes[0].arrivalEstimate?.level).toBe(ArrivalLevel.ON_TIME);
    expect(routes[1].arrivalEstimate).toEqual({
      level: ArrivalLevel.LATE,
      estimatedArrival: '2026-11-19T15:41:00Z',
      marginSeconds: -60,
      transferRisk: TransferRisk.NONE,
    });
    // The search is still the one of leaving now
    expect(planRoutes.mock.calls[0][0].dateTime).toHaveProperty(
      'earliestDeparture',
    );
  });

  it('has no arrivalEstimate without targetArrival', async () => {
    planRoutes.mockResolvedValue([METRO_ITINERARY]);
    const { routes } = await service.plan(queryOf());
    expect(routes[0]).not.toHaveProperty('arrivalEstimate');
  });

  it('asks for nothing else without public transport', async () => {
    planRoutes.mockResolvedValue([walkUntil('16:41')]);
    await service.plan(queryOf());
    expect(findSamples).not.toHaveBeenCalled();
    expect(findIncidents).not.toHaveBeenCalled();
  });

  it('answers an empty list when there is no route', async () => {
    planRoutes.mockResolvedValue([]);
    await expect(service.plan(queryOf())).resolves.toEqual({ routes: [] });
  });

  it('leaves out itineraries with a mode it cannot show', async () => {
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    planRoutes.mockResolvedValue([
      { legs: [leg({ mode: 'SCOOTER' })] },
      METRO_ITINERARY,
    ]);

    const { routes } = await service.plan(queryOf());

    expect(routes).toHaveLength(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('SCOOTER'));
  });

  it('logs the ids that are not in the database', async () => {
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    planRoutes.mockResolvedValue([METRO_ITINERARY]);

    await service.plan(queryOf());

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('tmb:1.215'));
  });

  it('answers 503 without naming the planner', async () => {
    planRoutes.mockRejectedValue(
      new ServiceUnavailableException('OpenTripPlanner is not reachable'),
    );

    await expect(service.plan(queryOf())).rejects.toThrow(
      new ServiceUnavailableException(PLANNER_UNAVAILABLE),
    );
  });

  describe('congestion (AProp!)', () => {
    it('asks once for the key stops of every route', async () => {
      planRoutes.mockResolvedValue([METRO_ITINERARY, walkUntil('16:35')]);

      await service.plan(queryOf());

      expect(estimate).toHaveBeenCalledTimes(1);
      const [locations, timeframe] = estimate.mock.calls[0] as [
        CongestionLocation[],
        { start: Date; end: Date },
      ];
      // The walk has no key stops; the metro boards at Passeig de Gràcia and
      // alights at Sagrada Família
      expect(locations).toEqual([
        { id: 'it0_board_0', latitude: 41.389416, longitude: 2.168243 },
        { id: 'it0_alight_1', latitude: 41.403985, longitude: 2.175106 },
      ]);
      expect(timeframe).toEqual({
        start: new Date('2026-11-19T15:16:30Z'),
        end: new Date('2026-11-19T15:32:11Z'),
      });
    });

    it('sorts a crowded route after a slower one, times untouched', async () => {
      planRoutes.mockResolvedValue([METRO_ITINERARY, walkUntil('16:35')]);
      estimate.mockImplementation(congestionOf(1));

      const { routes } = await service.plan(queryOf());

      // Metro: arrives 16:32:11 + 4 (board) + 2 (alight) = 16:38:11 > 16:35
      expect(routes.map((r) => r.stretches.length)).toEqual([1, 3]);
      const metro = routes[1];
      expect(metro.endTime).toBe('2026-11-19T15:32:11Z');
      expect(metro.congestionLevel).toBe(CongestionLevel.HIGH);
      expect(metro.congestionPenaltyMin).toBe(6);
      const transit = metro.stretches[1] as TransitStretchResponseDto;
      expect(transit.boardingCongestion).toEqual({
        level: CongestionLevel.HIGH,
        factor: 1,
        eventsCount: 3,
      });
      expect(transit.alightingCongestion).toEqual(transit.boardingCongestion);
      expect(routes[0]).not.toHaveProperty('congestionLevel');
    });

    it('does not reorder when the crowd is LOW', async () => {
      planRoutes.mockResolvedValue([walkUntil('16:35'), METRO_ITINERARY]);
      estimate.mockImplementation(congestionOf(0.3, CongestionLevel.LOW));

      const { routes } = await service.plan(queryOf());

      expect(routes.map((r) => r.stretches.length)).toEqual([3, 1]);
      expect(routes[0].congestionLevel).toBe(CongestionLevel.LOW);
      expect(routes[0].congestionPenaltyMin).toBe(0);
    });

    it('keeps the usual order and adds no fields without data', async () => {
      planRoutes.mockResolvedValue([walkUntil('16:35'), METRO_ITINERARY]);

      const { routes } = await service.plan(queryOf());

      expect(routes.map((r) => r.stretches.length)).toEqual([3, 1]);
      expect(routes[0]).not.toHaveProperty('congestionLevel');
      expect(routes[0]).not.toHaveProperty('congestionPenaltyMin');
      expect(routes[0].stretches[1]).not.toHaveProperty('boardingCongestion');
    });

    it('does not ask AProp! when it is off', async () => {
      isConfigured.mockReturnValue(false);
      planRoutes.mockResolvedValue([METRO_ITINERARY]);

      const { routes } = await service.plan(queryOf());

      expect(estimate).not.toHaveBeenCalled();
      expect(routes).toHaveLength(1);
    });

    it('still answers if the congestion lookup throws', async () => {
      jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      estimate.mockRejectedValue(new Error('boom'));
      planRoutes.mockResolvedValue([walkUntil('16:35'), METRO_ITINERARY]);

      const { routes } = await service.plan(queryOf());

      expect(routes.map((r) => r.stretches.length)).toEqual([3, 1]);
    });
  });
});
