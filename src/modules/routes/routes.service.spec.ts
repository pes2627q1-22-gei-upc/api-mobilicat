import { Logger, ServiceUnavailableException } from '@nestjs/common';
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
import { OtpService } from '../otp/otp.service';
import { RoutesQueryDto } from './dto/routes-query.dto';
import type { TransitStretchResponseDto } from './dto/stretch-response.dto';
import { ReliabilityFactor, ReliabilityLevel } from './enums/reliability.enum';
import { StretchMode } from './enums/stretch-mode.enum';
import { leg, lookup, METRO_ITINERARY } from './helpers/otp-plan.fixture';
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

describe('RoutesService', () => {
  let service: RoutesService;
  const planRoutes = jest.fn();
  const resolve = jest.fn();
  const findSamples = jest.fn();
  const findIncidents = jest.fn();

  beforeEach(async () => {
    planRoutes.mockReset();
    findIncidents.mockReset().mockResolvedValue([]);
    findSamples
      .mockReset()
      .mockImplementation((calls: unknown[]) =>
        Promise.resolve(calls.map(() => null)),
      );
    resolve.mockReset().mockImplementation(() => Promise.resolve(lookup()));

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
        locationId: null,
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
});
