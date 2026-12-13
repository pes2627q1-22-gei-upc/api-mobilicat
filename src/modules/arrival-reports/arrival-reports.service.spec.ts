import { HttpStatus, type HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import { ArrivalReport } from '../../database/entities/community/arrival-report.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { StopRoute } from '../../database/entities/gtfs/stop-route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import {
  TArrivalMatchMethod,
  TArrivalReportStatus,
} from '../../database/enums';
import { OtpService } from '../otp/otp.service';
import { ArrivalReportsService } from './arrival-reports.service';
import { ArrivalReportErrorCode } from './enums/arrival-report-error-code.enum';

const USER = 'u1b2c3d4-0000-4000-8000-000000000001';
const OTHER_USER = 'u2b2c3d4-0000-4000-8000-000000000001';
const ROUTE = 'a1b2c3d4-0000-4000-8000-000000000001';
const STOP = 'b1b2c3d4-0000-4000-8000-000000000001';
const AGENCY = 'c1b2c3d4-0000-4000-8000-000000000001';

// 2026-12-13 00:00 in Europe/Madrid, and 08:00 that day
const SERVICE_DAY = Date.parse('2026-12-12T23:00:00Z') / 1000;
const EIGHT = 8 * 3600;
const NOW = new Date((SERVICE_DAY + EIGHT + 240) * 1000);

const route = {
  routeId: ROUTE,
  agencyId: AGENCY,
  sourceId: 'R1',
  agency: { otpFeedId: 'generalitat', agencyTimezone: 'Europe/Madrid' },
};
const stop = { locationId: STOP, agencyId: AGENCY, sourceId: 'P1' };

/** OTP's answer: trip T1 scheduled at 08:00 and T2 at 08:30, line R1. */
const otpResult = {
  stop: {
    stoptimesForPatterns: [
      {
        pattern: { route: { gtfsId: 'generalitat:R1' } },
        stoptimes: (
          [
            ['T1', EIGHT],
            ['T2', EIGHT + 1800],
          ] as const
        ).map(([trip, at]) => ({
          serviceDay: SERVICE_DAY,
          scheduledArrival: at,
          // Waits 2 min at the stop
          scheduledDeparture: at + 120,
          realtimeArrival: at,
          realtime: false,
          realtimeState: 'SCHEDULED',
          stopPosition: 4,
          headsign: null,
          trip: {
            gtfsId: `generalitat:${trip}`,
            directionId: '0',
            tripHeadsign: 'Igualada',
          },
        })),
      },
    ],
  },
};

describe('ArrivalReportsService', () => {
  let service: ArrivalReportsService;
  const reportsRepo = {
    find: jest.fn(),
    countBy: jest.fn(),
    create: jest.fn((entity: object) => entity),
    save: jest.fn(),
    update: jest.fn(),
  };
  const routesRepo = { findOne: jest.fn() };
  const stopsRepo = { findOneBy: jest.fn() };
  const stopRoutesRepo = { existsBy: jest.fn() };
  const otpService = { graphql: jest.fn() };
  let minReports: number;

  const dto = { stopId: STOP, routeId: ROUTE };

  async function errorOf(promise: Promise<unknown>): Promise<HttpException> {
    try {
      await promise;
    } catch (error) {
      return error as HttpException;
    }
    throw new Error('Expected an error');
  }

  function errorCodeOf(error: HttpException): string | undefined {
    return (error.getResponse() as { errorCode?: string }).errorCode;
  }

  beforeEach(async () => {
    jest.clearAllMocks();
    minReports = 1;
    routesRepo.findOne.mockResolvedValue(route);
    stopsRepo.findOneBy.mockResolvedValue(stop);
    stopRoutesRepo.existsBy.mockResolvedValue(true);
    otpService.graphql.mockResolvedValue(otpResult);
    reportsRepo.find.mockResolvedValue([]);
    // Rate limit, then reports of the call
    reportsRepo.countBy.mockResolvedValueOnce(0).mockResolvedValueOnce(1);
    reportsRepo.save.mockImplementation((entity: object) =>
      Promise.resolve({ reportId: 'r1', ...entity }),
    );

    const moduleRef = await Test.createTestingModule({
      providers: [
        ArrivalReportsService,
        { provide: getRepositoryToken(ArrivalReport), useValue: reportsRepo },
        { provide: getRepositoryToken(Route), useValue: routesRepo },
        { provide: getRepositoryToken(Stop), useValue: stopsRepo },
        { provide: getRepositoryToken(StopRoute), useValue: stopRoutesRepo },
        { provide: OtpService, useValue: otpService },
        { provide: ConfigService, useValue: { get: () => minReports } },
      ],
    }).compile();
    service = moduleRef.get(ArrivalReportsService);
  });

  it('ties the report to the nearest call and publishes it', async () => {
    const response = await service.create(USER, dto, NOW);

    expect(otpService.graphql).toHaveBeenCalledWith(expect.any(String), {
      id: 'generalitat:P1',
      startTime: Math.floor(NOW.getTime() / 1000) - 3600,
      timeRange: 80 * 60,
      numberOfDepartures: 30,
    });
    expect(reportsRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: USER,
        routeId: ROUTE,
        stopId: STOP,
        directionId: null,
        tripSourceId: 'T1',
        serviceDate: '2026-12-13',
        stopSequence: 4,
        scheduledAt: new Date((SERVICE_DAY + EIGHT) * 1000),
        scheduledDepartureAt: new Date((SERVICE_DAY + EIGHT + 120) * 1000),
        observedAt: NOW,
        matchMethod: TArrivalMatchMethod.TIME,
        isAmbiguous: false,
      }),
    );
    expect(reportsRepo.update).toHaveBeenCalledWith(
      {
        routeId: ROUTE,
        tripSourceId: 'T1',
        serviceDate: '2026-12-13',
        stopSequence: 4,
        status: TArrivalReportStatus.PENDING,
      },
      { status: TArrivalReportStatus.PUBLISHED },
    );
    expect(response).toEqual({
      reportId: 'r1',
      routeId: ROUTE,
      stopId: STOP,
      tripSourceId: 'T1',
      serviceDate: '2026-12-13',
      stopSequence: 4,
      headsign: 'Igualada',
      scheduledArrival: new Date((SERVICE_DAY + EIGHT) * 1000),
      observedAt: NOW,
      delaySeconds: 240,
      isAmbiguous: false,
      status: TArrivalReportStatus.PUBLISHED,
    });
  });

  it('takes a null direction as unknown', async () => {
    // The trips go in direction 0; null must not filter them out
    const response = await service.create(
      USER,
      { ...dto, directionId: null },
      NOW,
    );
    expect(response.tripSourceId).toBe('T1');
    expect(reportsRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ directionId: null }),
    );
  });

  it('stays PENDING below ARRIVAL_REPORTS_MIN_REPORTS', async () => {
    minReports = 2;
    const moduleRef = await Test.createTestingModule({
      providers: [
        ArrivalReportsService,
        { provide: getRepositoryToken(ArrivalReport), useValue: reportsRepo },
        { provide: getRepositoryToken(Route), useValue: routesRepo },
        { provide: getRepositoryToken(Stop), useValue: stopsRepo },
        { provide: getRepositoryToken(StopRoute), useValue: stopRoutesRepo },
        { provide: OtpService, useValue: otpService },
        { provide: ConfigService, useValue: { get: () => minReports } },
      ],
    }).compile();
    service = moduleRef.get(ArrivalReportsService);

    const response = await service.create(USER, dto, NOW);
    expect(response.status).toBe(TArrivalReportStatus.PENDING);
    expect(reportsRepo.update).not.toHaveBeenCalled();
  });

  it('confirms the call another user reported moments ago', async () => {
    reportsRepo.find.mockResolvedValue([
      {
        userId: OTHER_USER,
        tripSourceId: 'T1',
        serviceDate: '2026-12-13',
        stopSequence: 4,
        observedAt: new Date(NOW.getTime() - 60_000),
      },
    ]);
    await service.create(USER, dto, NOW);
    expect(reportsRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ tripSourceId: 'T1' }),
    );
  });

  it('409 when the user already reported that vehicle', async () => {
    reportsRepo.find.mockResolvedValue([
      {
        userId: USER,
        tripSourceId: 'T1',
        serviceDate: '2026-12-13',
        stopSequence: 4,
        observedAt: new Date(NOW.getTime() - 60_000),
      },
    ]);
    const error = await errorOf(service.create(USER, dto, NOW));
    expect(error.getStatus()).toBe(HttpStatus.CONFLICT);
    expect(errorCodeOf(error)).toBe(ArrivalReportErrorCode.ALREADY_REPORTED);
    expect(reportsRepo.save).not.toHaveBeenCalled();
  });

  it('409 when the same report is saved twice at once', async () => {
    reportsRepo.save.mockRejectedValue(
      new QueryFailedError('INSERT', [], {
        code: '23505',
        constraint: 'uq_arrival_reports_user_call',
      } as unknown as Error),
    );
    const error = await errorOf(service.create(USER, dto, NOW));
    expect(error.getStatus()).toBe(HttpStatus.CONFLICT);
  });

  it('404 for an unknown line or stop', async () => {
    routesRepo.findOne.mockResolvedValueOnce(null);
    expect((await errorOf(service.create(USER, dto, NOW))).getStatus()).toBe(
      HttpStatus.NOT_FOUND,
    );
    stopsRepo.findOneBy.mockResolvedValueOnce(null);
    expect((await errorOf(service.create(USER, dto, NOW))).getStatus()).toBe(
      HttpStatus.NOT_FOUND,
    );
  });

  it('422 when the line does not call at the stop', async () => {
    stopRoutesRepo.existsBy.mockResolvedValue(false);
    const error = await errorOf(service.create(USER, dto, NOW));
    expect(error.getStatus()).toBe(HttpStatus.UNPROCESSABLE_ENTITY);
    expect(errorCodeOf(error)).toBe(ArrivalReportErrorCode.ROUTE_NOT_AT_STOP);
  });

  it('422 for an operator with official realtime', async () => {
    routesRepo.findOne.mockResolvedValue({
      ...route,
      agency: { otpFeedId: 'amb', agencyTimezone: 'Europe/Madrid' },
    });
    const error = await errorOf(service.create(USER, dto, NOW));
    expect(errorCodeOf(error)).toBe(
      ArrivalReportErrorCode.AGENCY_NOT_SUPPORTED,
    );
    expect(otpService.graphql).not.toHaveBeenCalled();
  });

  it('422 when no vehicle was expected around now', async () => {
    const error = await errorOf(
      service.create(USER, dto, new Date(NOW.getTime() + 3 * 3600_000)),
    );
    expect(error.getStatus()).toBe(HttpStatus.UNPROCESSABLE_ENTITY);
    expect(errorCodeOf(error)).toBe(ArrivalReportErrorCode.NO_MATCHING_TRIP);
  });

  it('429 over the rate limit', async () => {
    reportsRepo.countBy.mockReset().mockResolvedValue(10);
    const error = await errorOf(service.create(USER, dto, NOW));
    expect(error.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    expect(errorCodeOf(error)).toBe(ArrivalReportErrorCode.RATE_LIMITED);
    expect(otpService.graphql).not.toHaveBeenCalled();
  });
});
