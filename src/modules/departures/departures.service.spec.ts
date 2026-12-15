import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { In } from 'typeorm';
import {
  decodeJourneyId,
  encodeJourneyId,
} from '../../common/helpers/journey-id.helper';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { DelayPredictionService } from '../delays/delay-prediction.service';
import { DelayBasis } from '../delays/enums/delay-basis.enum';
import { OtpService } from '../otp/otp.service';
import { ProvidersService } from '../providers/providers.service';
import { DeparturesService } from './departures.service';
import { DeparturesQueryDto } from './dto/departures-query.dto';
import { CoverageStatus } from './enums/coverage-status.enum';
import { DepartureStatus } from './enums/departure-status.enum';
import { RealtimeStatus } from './enums/realtime-status.enum';
import { TimeSource } from './enums/time-source.enum';

const TMB = '0b7c4e1a-5d2f-4a3b-8c9d-1e2f3a4b5c6d';
const STOP = 'a1b2c3d4-0000-4000-8000-000000000001';
const L47 = 'f0e1d2c3-0000-4000-8000-000000000047';
const L59 = 'f0e1d2c3-0000-4000-8000-000000000059';

const tmb = {
  agencyId: TMB,
  sourceId: 'tmb:tmb',
  otpFeedId: 'tmb',
  agencyTimezone: 'Europe/Madrid',
};
const stop = { stopId: STOP, agencyId: TMB, sourceId: '2.955.697006' };
const routes = [
  { routeId: L47, sourceId: '2.47.3083' },
  { routeId: L59, sourceId: '2.59.2860' },
];

// 29 Oct 2026, 00:00 in Barcelona (UTC+1)
const SERVICE_DAY = Date.UTC(2026, 9, 28, 23) / 1000;

function stoptime(
  tripSourceId: string,
  scheduledDeparture: number,
  overrides: Record<string, unknown> = {},
) {
  return {
    serviceDay: SERVICE_DAY,
    scheduledArrival: scheduledDeparture - 20,
    scheduledDeparture,
    realtimeArrival: scheduledDeparture - 20,
    realtimeDeparture: scheduledDeparture,
    realtime: false,
    realtimeState: 'SCHEDULED',
    stopPosition: 6,
    headsign: null,
    trip: {
      gtfsId: `tmb:${tripSourceId}`,
      directionId: '0',
      tripHeadsign: 'Canyelles',
    },
    ...overrides,
  };
}

function pattern(routeGtfsId: string, stoptimes: unknown[]) {
  return { pattern: { route: { gtfsId: routeGtfsId } }, stoptimes };
}

function departuresQuery(
  query: Partial<DeparturesQueryDto> = {},
): DeparturesQueryDto {
  return Object.assign(
    new DeparturesQueryDto(),
    { at: '2026-10-29T22:00:00+01:00' },
    query,
  );
}

describe('DeparturesService', () => {
  let service: DeparturesService;
  const stopsRepo = { findOneBy: jest.fn() };
  const routesRepo = { find: jest.fn() };
  const findOneOrFail = jest.fn();
  const graphql = jest.fn();
  const predict = jest.fn();

  /** OTP answers with these patterns at the stop. */
  function otpReturns(...patterns: unknown[]): void {
    graphql.mockResolvedValue({ stop: { stoptimesForPatterns: patterns } });
  }

  beforeEach(async () => {
    jest.resetAllMocks();
    findOneOrFail.mockResolvedValue(tmb);
    stopsRepo.findOneBy.mockResolvedValue(stop);
    routesRepo.find.mockResolvedValue(routes);
    predict.mockImplementation((calls: unknown[]) =>
      Promise.resolve(calls.map(() => null)),
    );

    const moduleRef = await Test.createTestingModule({
      providers: [
        DeparturesService,
        { provide: getRepositoryToken(Stop), useValue: stopsRepo },
        { provide: getRepositoryToken(Route), useValue: routesRepo },
        { provide: ProvidersService, useValue: { findOneOrFail } },
        { provide: OtpService, useValue: { graphql } },
        { provide: DelayPredictionService, useValue: { predict } },
      ],
    }).compile();

    service = moduleRef.get(DeparturesService);
  });

  it('returns the departures of the lines of the agency, in time order', async () => {
    otpReturns(
      pattern('tmb:2.47.3083', [
        stoptime('2.47.55.3387272.3083', 81400),
        stoptime('2.47.55.3387271.3083', 80200),
      ]),
      pattern('tmb:2.59.2860', [
        stoptime('2.59.66.3398655.2860', 80322, {
          stopPosition: 10,
          headsign: 'Pl. Reina Maria Cristina',
        }),
      ]),
    );

    const board = await service.getBoard(TMB, STOP, departuresQuery());

    expect(graphql).toHaveBeenCalledWith(expect.any(String), {
      id: 'tmb:2.955.697006',
      startTime: Date.parse('2026-10-29T22:00:00+01:00') / 1000,
      timeRange: 120 * 60,
      numberOfDepartures: 51,
    });
    expect(routesRepo.find).toHaveBeenCalledWith({
      select: { routeId: true, sourceId: true },
      where: { agencyId: TMB, sourceId: In(['2.47.3083', '2.59.2860']) },
    });
    expect(board.coverage).toEqual(
      expect.objectContaining({
        status: CoverageStatus.SUPPORTED,
        realtimeStatus: RealtimeStatus.LIVE,
      }),
    );
    expect(board.truncated).toBe(false);
    expect(board.departures.map((departure) => departure.tripSourceId)).toEqual(
      ['2.47.55.3387271.3083', '2.59.66.3398655.2860', '2.47.55.3387272.3083'],
    );

    const journeyId = encodeJourneyId('2.47.55.3387271.3083', '2026-10-29');
    expect(board.departures[0]).toEqual({
      id: `${journeyId}:6`,
      journeyId,
      tripId: null,
      tripSourceId: '2.47.55.3387271.3083',
      serviceDate: '2026-10-29',
      routeId: L47,
      directionId: false,
      headsign: 'Canyelles',
      stopId: STOP,
      stopSourceId: '2.955.697006',
      stopSequence: 6,
      // 22:16:20 and 22:16:40 in Barcelona
      scheduledArrival: new Date('2026-10-29T21:16:20Z'),
      scheduledDeparture: new Date('2026-10-29T21:16:40Z'),
      realtimeArrival: null,
      realtimeDeparture: null,
      effectiveTime: new Date('2026-10-29T21:16:40Z'),
      timeSource: TimeSource.SCHEDULED,
      status: DepartureStatus.SCHEDULED,
      vehicleIds: [],
      predictionUpdatedAt: null,
      expectedDelay: null,
    });
    expect(decodeJourneyId(board.departures[0].journeyId)).toEqual({
      tripSourceId: '2.47.55.3387271.3083',
      serviceDate: '2026-10-29',
    });
    expect(board.departures[1].headsign).toBe('Pl. Reina Maria Cristina');
  });

  it('orders and times the departures by their realtime times', async () => {
    otpReturns(
      pattern('tmb:2.47.3083', [
        // Scheduled first, but 5 minutes late
        stoptime('2.47.55.3387271.3083', 80200, {
          realtime: true,
          realtimeState: 'UPDATED',
          realtimeArrival: 80480,
          realtimeDeparture: 80500,
        }),
        stoptime('2.47.55.3387272.3083', 80400),
      ]),
    );

    const { departures } = await service.getBoard(TMB, STOP, departuresQuery());

    expect(departures.map((departure) => departure.tripSourceId)).toEqual([
      '2.47.55.3387272.3083',
      '2.47.55.3387271.3083',
    ]);
    expect(departures[1]).toEqual(
      expect.objectContaining({
        scheduledDeparture: new Date('2026-10-29T21:16:40Z'),
        realtimeArrival: new Date('2026-10-29T21:21:20Z'),
        realtimeDeparture: new Date('2026-10-29T21:21:40Z'),
        effectiveTime: new Date('2026-10-29T21:21:40Z'),
        timeSource: TimeSource.REALTIME,
      }),
    );
  });

  it('leaves out the lines of other agencies without using up the limit', async () => {
    otpReturns(
      // Not one of our lines: another agency that calls at the stop
      pattern('tmb:9.999.0001', [
        stoptime('9.999.1', 80000),
        stoptime('9.999.2', 80010),
        stoptime('9.999.3', 80020),
      ]),
      pattern('tmb:2.47.3083', [
        stoptime('2.47.55.3387271.3083', 80200),
        stoptime('2.47.55.3387272.3083', 81400),
      ]),
    );

    const board = await service.getBoard(
      TMB,
      STOP,
      departuresQuery({ limit: 2 }),
    );

    expect(graphql).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ numberOfDepartures: 3 }),
    );
    expect(board.departures.map((departure) => departure.routeId)).toEqual([
      L47,
      L47,
    ]);
    expect(board.truncated).toBe(false);
  });

  it('is truncated when there are more departures than the limit', async () => {
    otpReturns(
      pattern('tmb:2.47.3083', [
        stoptime('2.47.55.3387271.3083', 80200),
        stoptime('2.47.55.3387272.3083', 81400),
      ]),
      pattern('tmb:2.59.2860', [stoptime('2.59.66.3398655.2860', 80322)]),
    );

    const board = await service.getBoard(
      TMB,
      STOP,
      departuresQuery({ limit: 2 }),
    );

    expect(board.departures).toHaveLength(2);
    expect(board.truncated).toBe(true);
  });

  it('filters by line and by direction', async () => {
    otpReturns(
      pattern('tmb:2.47.3083', [stoptime('2.47.55.3387271.3083', 80200)]),
      pattern('tmb:2.59.2860', [
        stoptime('2.59.66.3398655.2860', 80322),
        stoptime('2.59.67.3398700.2860', 80900, {
          trip: {
            gtfsId: 'tmb:2.59.67.3398700.2860',
            directionId: '1',
            tripHeadsign: 'Pl. Reina Maria Cristina',
          },
        }),
      ]),
    );

    const byLine = await service.getBoard(
      TMB,
      STOP,
      departuresQuery({ routeId: L59 }),
    );
    const byDirection = await service.getBoard(
      TMB,
      STOP,
      departuresQuery({ directionId: true }),
    );

    expect(byLine.departures.map((departure) => departure.routeId)).toEqual([
      L59,
      L59,
    ]);
    expect(byDirection.departures).toEqual([
      expect.objectContaining({
        tripSourceId: '2.59.67.3398700.2860',
        directionId: true,
      }),
    ]);
  });

  it('has no direction when the feed gives no direction_id', async () => {
    otpReturns(
      pattern('tmb:2.47.3083', [
        stoptime('2.47.55.3387271.3083', 80200, {
          trip: {
            gtfsId: 'tmb:2.47.55.3387271.3083',
            directionId: null,
            tripHeadsign: null,
          },
        }),
      ]),
    );

    const all = await service.getBoard(TMB, STOP, departuresQuery());
    const outbound = await service.getBoard(
      TMB,
      STOP,
      departuresQuery({ directionId: false }),
    );

    expect(all.departures[0]).toEqual(
      expect.objectContaining({ directionId: null, headsign: null }),
    );
    expect(outbound.departures).toEqual([]);
  });

  it('says where it goes by its last stop when the feed has no headsign', async () => {
    otpReturns({
      pattern: {
        route: { gtfsId: 'tmb:2.47.3083' },
        stops: [{ name: 'Pl. Catalunya' }, { name: 'Canyelles' }],
      },
      stoptimes: [
        stoptime('2.47.55.3387271.3083', 80200, {
          trip: {
            gtfsId: 'tmb:2.47.55.3387271.3083',
            directionId: '0',
            tripHeadsign: null,
          },
        }),
      ],
    });

    const board = await service.getBoard(TMB, STOP, departuresQuery());

    expect(board.departures[0].headsign).toBe('Canyelles');
  });

  it('gives the right service date on the day the clocks go forward', async () => {
    // 29 Mar 2026: the service day starts at noon minus 12 h, which is
    // 23:00 on 28 Mar in Barcelona
    otpReturns(
      pattern('tmb:2.47.3083', [
        stoptime('2.47.55.3387271.3083', 80200, {
          serviceDay: Date.UTC(2026, 2, 28, 22) / 1000,
        }),
      ]),
    );

    const { departures } = await service.getBoard(TMB, STOP, departuresQuery());

    expect(departures[0].serviceDate).toBe('2026-03-29');
  });

  it('has no realtime for a feed without a stop-time-updater', async () => {
    findOneOrFail.mockResolvedValue({ ...tmb, otpFeedId: 'generalitat' });
    otpReturns();

    const board = await service.getBoard(TMB, STOP, departuresQuery());

    expect(board.coverage.realtimeStatus).toBe(RealtimeStatus.UNAVAILABLE);
    expect(board.departures).toEqual([]);
  });

  it('is UNSUPPORTED for an agency that is not in OTP', async () => {
    findOneOrFail.mockResolvedValue({ ...tmb, otpFeedId: null });

    const board = await service.getBoard(TMB, STOP, departuresQuery());

    expect(board.coverage.status).toBe(CoverageStatus.UNSUPPORTED);
    expect(board.departures).toEqual([]);
    expect(graphql).not.toHaveBeenCalled();
  });

  it('throws NotFoundException when the stop does not exist', async () => {
    stopsRepo.findOneBy.mockResolvedValue(null);

    await expect(
      service.getBoard(TMB, STOP, departuresQuery()),
    ).rejects.toThrow(NotFoundException);
    expect(graphql).not.toHaveBeenCalled();
  });

  it('predicts the delay only of the departures without realtime', async () => {
    const usual = { seconds: 90, sampleSize: 30, basis: DelayBasis.TIME };
    predict.mockResolvedValue([usual]);
    otpReturns(
      pattern('tmb:2.47.3083', [
        stoptime('live', 80200, { realtime: true, realtimeState: 'UPDATED' }),
        stoptime('cancelled', 80300, { realtimeState: 'CANCELED' }),
        stoptime('scheduled', 80400),
      ]),
    );

    const { departures } = await service.getBoard(TMB, STOP, departuresQuery());

    expect(predict).toHaveBeenCalledWith([
      {
        routeId: L47,
        stopId: STOP,
        scheduledAt: departures[2].scheduledDeparture,
      },
    ]);
    expect(departures.map(({ expectedDelay }) => expectedDelay)).toEqual([
      null,
      null,
      usual,
    ]);
  });
});
