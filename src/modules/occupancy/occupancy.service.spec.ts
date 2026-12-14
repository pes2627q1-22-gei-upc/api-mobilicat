import { HttpStatus, type HttpException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { In, IsNull, MoreThan } from 'typeorm';
import { encodeJourneyId } from '../../common/helpers/journey-id.helper';
import { OccupancyReport } from '../../database/entities/community/occupancy-report.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { TOccupancyLevel } from '../../database/enums';
import { OtpService } from '../otp/otp.service';
import type { CreateOccupancyReportDto } from './dto/create-occupancy-report.dto';
import { OccupancyReportErrorCode } from './enums/occupancy-report-error-code.enum';
import { OccupancySource } from './enums/occupancy-source.enum';
import {
  MIN_REPORT_INTERVAL_MS,
  OCCUPANCY_WINDOW_MS,
} from './occupancy.constants';
import { OccupancyService } from './occupancy.service';

const USER = 'u1b2c3d4-0000-4000-8000-000000000001';
const OTHER_USER = 'u2b2c3d4-0000-4000-8000-000000000001';
const ROUTE = 'a1b2c3d4-0000-4000-8000-000000000001';
const OTHER_ROUTE = 'a2b2c3d4-0000-4000-8000-000000000001';
const STOP = 'b1b2c3d4-0000-4000-8000-000000000001';
const AGENCY = 'c1b2c3d4-0000-4000-8000-000000000001';

// 10:00 in Europe/Madrid
const NOW = new Date('2026-12-13T09:00:00Z');
const TODAY = '2026-12-13';
// trip_ids can have a | in them
const TRIP = '6c4bdae3|622dc5e2';
const JOURNEY = encodeJourneyId(TRIP, TODAY);

/** How the app spots the 404 of an unknown line or trip. */
const APP_PATTERN = /\b(route|journey|trip|line|vehicle)/i;

const route = {
  routeId: ROUTE,
  agencyId: AGENCY,
  sourceId: 'R1',
  agency: { otpFeedId: 'fgc', agencyTimezone: 'Europe/Madrid' },
};

const otpTrip = (gtfsId = 'fgc:R1') => ({
  trip: { route: { gtfsId }, onServiceDate: { serviceDate: TODAY } },
});

describe('OccupancyService', () => {
  let service: OccupancyService;
  const reportsRepo = {
    existsBy: jest.fn(),
    insert: jest.fn(),
    find: jest.fn(),
  };
  const routesRepo = { findOne: jest.fn() };
  const stopsRepo = { existsBy: jest.fn() };
  const otpService = { graphql: jest.fn() };
  /** The rows that find() gives: insert() adds to them. */
  let rows: object[];

  // As the app sends it from the card of a vehicle
  const dto = {
    agencyId: AGENCY,
    routeId: ROUTE,
    journeyId: JOURNEY,
    vehicleId: 'V-7',
    stopId: null,
    level: TOccupancyLevel.FULL,
  };

  const row = (overrides: Partial<OccupancyReport> = {}) => ({
    userId: OTHER_USER,
    routeId: ROUTE,
    tripSourceId: TRIP,
    serviceDate: TODAY,
    level: TOccupancyLevel.EMPTY,
    reportedAt: new Date(NOW.getTime() - 60_000),
    ...overrides,
  });

  async function errorOf(promise: Promise<unknown>): Promise<HttpException> {
    try {
      await promise;
    } catch (error) {
      return error as HttpException;
    }
    throw new Error('Expected an error');
  }

  async function expectUnknown(
    overrides: Partial<CreateOccupancyReportDto> = {},
  ): Promise<void> {
    const error = await errorOf(
      service.report(USER, { ...dto, ...overrides }, NOW),
    );
    expect(error.getStatus()).toBe(HttpStatus.NOT_FOUND);
    expect(error.message).toMatch(APP_PATTERN);
    expect(reportsRepo.insert).not.toHaveBeenCalled();
  }

  beforeEach(async () => {
    jest.resetAllMocks();
    rows = [];
    routesRepo.findOne.mockResolvedValue(route);
    stopsRepo.existsBy.mockResolvedValue(true);
    otpService.graphql.mockResolvedValue(otpTrip());
    reportsRepo.existsBy.mockResolvedValue(false);
    reportsRepo.insert.mockImplementation((entity: object) => {
      rows.push(entity);
      return Promise.resolve();
    });
    reportsRepo.find.mockImplementation(() => Promise.resolve(rows));

    const moduleRef = await Test.createTestingModule({
      providers: [
        OccupancyService,
        { provide: getRepositoryToken(OccupancyReport), useValue: reportsRepo },
        { provide: getRepositoryToken(Route), useValue: routesRepo },
        { provide: getRepositoryToken(Stop), useValue: stopsRepo },
        { provide: OtpService, useValue: otpService },
      ],
    }).compile();
    service = moduleRef.get(OccupancyService);
  });

  describe('report', () => {
    it('saves the report of a trip and returns its estimate', async () => {
      const estimate = await service.report(USER, dto, NOW);

      expect(routesRepo.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { routeId: ROUTE, agencyId: AGENCY },
        }),
      );
      expect(otpService.graphql).toHaveBeenCalledWith(expect.any(String), {
        id: `fgc:${TRIP}`,
        serviceDate: TODAY,
      });
      expect(reportsRepo.insert).toHaveBeenCalledWith({
        userId: USER,
        routeId: ROUTE,
        tripSourceId: TRIP,
        serviceDate: TODAY,
        vehicleId: 'V-7',
        stopId: null,
        level: TOccupancyLevel.FULL,
        reportedAt: NOW,
      });
      expect(estimate).toEqual({
        level: TOccupancyLevel.FULL,
        source: OccupancySource.USERS,
        reportCount: 1,
        updatedAt: NOW,
      });
    });

    it('recalculates the estimate with the reports of others', async () => {
      rows.push(row({ userId: 'a' }), row({ userId: 'b' }));
      const estimate = await service.report(USER, dto, NOW);
      expect(estimate).toEqual({
        level: TOccupancyLevel.MODERATE,
        source: OccupancySource.USERS,
        reportCount: 3,
        updatedAt: NOW,
      });
    });

    it('is about the line without a journeyId', async () => {
      const estimate = await service.report(
        USER,
        { ...dto, journeyId: null, vehicleId: null },
        NOW,
      );
      expect(otpService.graphql).not.toHaveBeenCalled();
      expect(reportsRepo.existsBy).toHaveBeenCalledWith(
        expect.objectContaining({
          routeId: ROUTE,
          tripSourceId: IsNull(),
          serviceDate: IsNull(),
        }),
      );
      expect(reportsRepo.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          tripSourceId: null,
          serviceDate: null,
          vehicleId: null,
        }),
      );
      expect(estimate.reportCount).toBe(1);
    });

    it('saves the stop the user reports from', async () => {
      await service.report(USER, { ...dto, stopId: STOP }, NOW);
      expect(stopsRepo.existsBy).toHaveBeenCalledWith({
        locationId: STOP,
        agencyId: AGENCY,
      });
      expect(reportsRepo.insert).toHaveBeenCalledWith(
        expect.objectContaining({ stopId: STOP }),
      );
    });

    it('takes an empty vehicleId as none', async () => {
      await service.report(USER, { ...dto, vehicleId: '' }, NOW);
      expect(reportsRepo.insert).toHaveBeenCalledWith(
        expect.objectContaining({ vehicleId: null }),
      );
    });

    it('404 for an unknown line', async () => {
      routesRepo.findOne.mockResolvedValue(null);
      await expectUnknown();
    });

    it('404 for an unknown stop', async () => {
      stopsRepo.existsBy.mockResolvedValue(false);
      await expectUnknown({ stopId: STOP });
    });

    it('404 for a malformed journeyId, without asking OTP', async () => {
      await expectUnknown({ journeyId: 'j-1' });
      await expectUnknown({ journeyId: '' });
      expect(otpService.graphql).not.toHaveBeenCalled();
    });

    it.each(['2026-12-11', '2026-12-15', '2026-99-99'])(
      '404 for a trip of %s, without asking OTP',
      async (serviceDate) => {
        await expectUnknown({ journeyId: encodeJourneyId(TRIP, serviceDate) });
        expect(otpService.graphql).not.toHaveBeenCalled();
      },
    );

    it.each(['2026-12-12', TODAY, '2026-12-14'])(
      'accepts a trip of %s',
      async (serviceDate) => {
        await service.report(
          USER,
          { ...dto, journeyId: encodeJourneyId(TRIP, serviceDate) },
          NOW,
        );
        expect(reportsRepo.insert).toHaveBeenCalledWith(
          expect.objectContaining({ serviceDate }),
        );
      },
    );

    it('404 for a trip OTP does not know', async () => {
      otpService.graphql.mockResolvedValue({ trip: null });
      await expectUnknown();
    });

    it('404 for a trip that does not run that day', async () => {
      otpService.graphql.mockResolvedValue({
        trip: { route: { gtfsId: 'fgc:R1' }, onServiceDate: null },
      });
      await expectUnknown();
    });

    it('404 for a trip of another line', async () => {
      otpService.graphql.mockResolvedValue(otpTrip('fgc:R2'));
      await expectUnknown();
    });

    it('404 for a trip of an agency that is not in OTP', async () => {
      routesRepo.findOne.mockResolvedValue({
        ...route,
        agency: { ...route.agency, otpFeedId: null },
      });
      await expectUnknown();
    });

    it('429 when the user reported the same trip recently', async () => {
      reportsRepo.existsBy.mockResolvedValue(true);
      const error = await errorOf(service.report(USER, dto, NOW));

      expect(reportsRepo.existsBy).toHaveBeenCalledWith({
        userId: USER,
        routeId: ROUTE,
        tripSourceId: TRIP,
        serviceDate: TODAY,
        reportedAt: MoreThan(new Date(NOW.getTime() - MIN_REPORT_INTERVAL_MS)),
      });
      expect(error.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
      expect(error.getResponse()).toMatchObject({
        errorCode: OccupancyReportErrorCode.RATE_LIMITED,
      });
      expect(reportsRepo.insert).not.toHaveBeenCalled();
    });
  });

  describe('estimate', () => {
    const journey = { tripSourceId: TRIP, serviceDate: TODAY };

    it('asks for the recent reports of every line at once', async () => {
      await service.estimate(
        [
          { routeId: ROUTE, journey },
          { routeId: ROUTE, journey: null },
          { routeId: OTHER_ROUTE, journey: null },
        ],
        NOW,
      );
      expect(reportsRepo.find).toHaveBeenCalledTimes(1);
      expect(reportsRepo.find).toHaveBeenCalledWith({
        where: {
          routeId: In([ROUTE, OTHER_ROUTE]),
          reportedAt: MoreThan(new Date(NOW.getTime() - OCCUPANCY_WINDOW_MS)),
        },
      });
    });

    it('keeps the order, with null where there are no reports', async () => {
      rows = [
        row({ userId: 'a', level: TOccupancyLevel.FULL }),
        // The same trip on another day, and another trip
        row({ userId: 'b', serviceDate: '2026-12-12' }),
        row({ userId: 'c', tripSourceId: 'T2' }),
        // About the line
        row({ userId: 'd', tripSourceId: null, serviceDate: null }),
        // The same trip_id in another line
        row({ userId: 'e', routeId: OTHER_ROUTE }),
      ];
      const estimates = await service.estimate(
        [
          { routeId: ROUTE, journey: { ...journey, tripSourceId: 'T3' } },
          { routeId: ROUTE, journey },
          { routeId: ROUTE, journey: null },
          { routeId: OTHER_ROUTE, journey },
        ],
        NOW,
      );
      expect(estimates[0]).toBeNull();
      expect(estimates[1]).toMatchObject({
        level: TOccupancyLevel.FULL,
        reportCount: 1,
      });
      // A line takes the reports of its trips too
      expect(estimates[2]?.reportCount).toBe(4);
      expect(estimates[3]).toMatchObject({
        level: TOccupancyLevel.EMPTY,
        reportCount: 1,
      });
    });

    it('does not query without targets', async () => {
      await expect(service.estimate([], NOW)).resolves.toEqual([]);
      expect(reportsRepo.find).not.toHaveBeenCalled();
    });
  });
});
