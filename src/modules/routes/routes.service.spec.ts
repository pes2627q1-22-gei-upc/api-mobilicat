import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import type {
  OtpLeg,
  OtpPlanRequest,
} from '../otp/interfaces/otp-plan.interface';
import { DelayPredictionService } from '../delays/delay-prediction.service';
import { DelayBasis } from '../delays/enums/delay-basis.enum';
import { OtpService } from '../otp/otp.service';
import { RoutesQueryDto } from './dto/routes-query.dto';
import type { TransitStretchResponseDto } from './dto/stretch-response.dto';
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
  const predict = jest.fn();

  beforeEach(async () => {
    planRoutes.mockReset();
    predict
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
        { provide: DelayPredictionService, useValue: { predict } },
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
    const usual = { seconds: 90, sampleSize: 30, basis: DelayBasis.TIME };
    predict.mockResolvedValue([usual]);
    const [walk, metro] = METRO_ITINERARY.legs as OtpLeg[];
    const scheduled: OtpLeg = {
      ...metro,
      start: { ...metro.start, estimated: null },
      end: { ...metro.end, estimated: null },
    };
    planRoutes.mockResolvedValue([{ legs: [walk, scheduled] }]);

    const { routes } = await service.plan(queryOf());

    const stretch = routes[0].stretches[1] as TransitStretchResponseDto;
    expect(stretch.expectedDelay).toEqual(usual);
    expect(predict).toHaveBeenCalledWith([
      expect.objectContaining({
        routeId: stretch.routeId,
        stopId: stretch.from.stopId,
        scheduledAt: new Date(stretch.scheduledStartTime),
      }),
    ]);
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
