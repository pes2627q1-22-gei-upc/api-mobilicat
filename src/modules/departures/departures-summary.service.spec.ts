import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { In } from 'typeorm';
import { encodeJourneyId } from '../../common/helpers/journey-id.helper';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { OtpService } from '../otp/otp.service';
import {
  DeparturesSummaryService,
  SUMMARY_CACHE_TTL_MS,
  SUMMARY_FALLBACK_MAX_AGE_MS,
  SUMMARY_OTP_TIMEOUT_MS,
} from './departures-summary.service';
import { DeparturesSummaryQueryDto } from './dto/departures-summary-query.dto';
import { SummaryStatus } from './enums/summary-status.enum';

const TMB = '0b7c4e1a-5d2f-4a3b-8c9d-1e2f3a4b5c6d';
const RENFE = '0b7c4e1a-5d2f-4a3b-8c9d-00000000000f';
const BICING = '0b7c4e1a-5d2f-4a3b-8c9d-0000000000b1';
const STOP_A = 'a1b2c3d4-0000-4000-8000-000000000001';
const STOP_B = 'a1b2c3d4-0000-4000-8000-000000000002';
const STOP_C = 'a1b2c3d4-0000-4000-8000-000000000003';
const UNKNOWN = 'a1b2c3d4-0000-4000-8000-0000000000ff';
const V15 = 'f0e1d2c3-0000-4000-8000-000000000015';
const H6 = 'f0e1d2c3-0000-4000-8000-000000000006';
const R2 = 'f0e1d2c3-0000-4000-8000-0000000000a2';

const tmb = { otpFeedId: 'tmb', agencyTimezone: 'Europe/Madrid' };
const renfe = { otpFeedId: 'renfe', agencyTimezone: 'Europe/Madrid' };
const noOtp = { otpFeedId: null, agencyTimezone: 'Europe/Madrid' };

const stopA = {
  stopId: STOP_A,
  agencyId: TMB,
  sourceId: '2.100.1',
  stopName: 'Pl. Catalunya',
  stopCode: '100',
  agency: tmb,
};
const stopB = {
  stopId: STOP_B,
  agencyId: RENFE,
  sourceId: '71801',
  stopName: 'Barcelona-Sants',
  stopCode: null,
  agency: renfe,
};
const stopC = {
  stopId: STOP_C,
  agencyId: BICING,
  sourceId: 'x',
  stopName: 'No OTP',
  stopCode: null,
  agency: noOtp,
};

const route = (routeId: string, agencyId: string, sourceId: string) => ({
  routeId,
  agencyId,
  sourceId,
  routeShortName: sourceId,
  routeLongName: null,
  routeType: 'BUS',
  routeColor: 0xff0000ff,
  routeTextColor: 0xffffffff,
});
const routes = [
  route(V15, TMB, 'V15'),
  route(H6, TMB, 'H6'),
  route(R2, RENFE, 'R2'),
];

// 11 Dec 2026, 13:00 in Barcelona (UTC+1)
const NOW = Date.parse('2026-12-11T12:00:00Z');
// 11 Dec 2026, 00:00 in Barcelona
const SERVICE_DAY = Date.UTC(2026, 11, 10, 23) / 1000;
/** Seconds of the service day at hh:mm in Barcelona. */
const at = (hh: number, mm: number): number => hh * 3600 + mm * 60;

function stoptime(
  trip: string,
  scheduledDeparture: number,
  overrides: Record<string, unknown> = {},
) {
  return {
    serviceDay: SERVICE_DAY,
    scheduledArrival: scheduledDeparture,
    scheduledDeparture,
    realtimeArrival: scheduledDeparture,
    realtimeDeparture: scheduledDeparture,
    realtime: false,
    realtimeState: 'SCHEDULED',
    stopPosition: 3,
    headsign: null,
    trip: { gtfsId: `tmb:${trip}`, directionId: '0', tripHeadsign: 'Mar' },
    ...overrides,
  };
}

function pattern(routeGtfsId: string, stoptimes: unknown[]) {
  return { pattern: { route: { gtfsId: routeGtfsId } }, stoptimes };
}

function summaryQuery(
  query: Partial<DeparturesSummaryQueryDto>,
): DeparturesSummaryQueryDto {
  return Object.assign(new DeparturesSummaryQueryDto(), query);
}

describe('DeparturesSummaryService', () => {
  let service: DeparturesSummaryService;
  const stopsRepo = { find: jest.fn(), createQueryBuilder: jest.fn() };
  const routesRepo = { find: jest.fn() };
  const graphql = jest.fn();

  /** OTP answers with these stops, each with its patterns. */
  function otpReturns(stops: Record<string, unknown[]>): void {
    graphql.mockResolvedValue({
      stops: Object.entries(stops).map(([gtfsId, stoptimesForPatterns]) => ({
        gtfsId,
        stoptimesForPatterns,
      })),
    });
  }

  /** Every operator and OTP itself are down. */
  function otpIsDown(): void {
    graphql.mockRejectedValue(
      new ServiceUnavailableException('OpenTripPlanner is not reachable'),
    );
  }

  const v15At13 = () =>
    pattern('tmb:V15', [
      stoptime('v15.1', at(13, 4)),
      stoptime('v15.2', at(13, 12)),
      stoptime('v15.3', at(13, 20)),
      stoptime('v15.4', at(13, 28)),
    ]);

  beforeEach(async () => {
    jest.resetAllMocks();
    jest.useFakeTimers({ now: NOW });
    stopsRepo.find.mockResolvedValue([stopA, stopB]);
    routesRepo.find.mockResolvedValue(routes);

    const moduleRef = await Test.createTestingModule({
      providers: [
        DeparturesSummaryService,
        { provide: getRepositoryToken(Stop), useValue: stopsRepo },
        { provide: getRepositoryToken(Route), useValue: routesRepo },
        { provide: OtpService, useValue: { graphql } },
      ],
    }).compile();

    service = moduleRef.get(DeparturesSummaryService);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([
    ['neither lat/lon nor stops', {}],
    ['both lat/lon and stops', { lat: 41.38, lon: 2.17, stops: [STOP_A] }],
  ])('rejects %s', async (_, query) => {
    await expect(service.getSummary(summaryQuery(query))).rejects.toThrow(
      BadRequestException,
    );
    expect(graphql).not.toHaveBeenCalled();
  });

  it('groups the next departures by line with the minutes left', async () => {
    otpReturns({
      'tmb:2.100.1': [
        v15At13(),
        pattern('tmb:H6', [
          // 3.5 minutes late: scheduled 13:01, leaves 13:04:30
          stoptime('h6.1', at(13, 1), {
            realtime: true,
            realtimeState: 'UPDATED',
            realtimeDeparture: at(13, 4) + 30,
          }),
          stoptime('h6.2', at(13, 2), {
            realtime: true,
            realtimeState: 'UPDATED',
          }),
        ]),
        // A line of another agency at the same stop
        pattern('tmb:R2', [stoptime('r2.1', at(13, 1))]),
      ],
      'renfe:71801': [],
    });

    const summary = await service.getSummary(
      summaryQuery({ stops: [STOP_A, STOP_B] }),
    );

    expect(graphql).toHaveBeenCalledTimes(1);
    expect(graphql).toHaveBeenCalledWith(expect.any(String), {
      ids: ['tmb:2.100.1', 'renfe:71801'],
      startTime: NOW / 1000,
      timeRange: 3 * 60 * 60,
      numberOfDepartures: 6,
    });
    expect(routesRepo.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          agencyId: In([TMB, RENFE]),
          sourceId: In(['V15', 'H6', 'R2']),
        },
      }),
    );
    expect(summary.generatedAt).toEqual(new Date(NOW));
    expect(summary.stops.map((stop) => stop.stopId)).toEqual([STOP_A, STOP_B]);

    const [plCatalunya, sants] = summary.stops;
    expect(plCatalunya).toEqual(
      expect.objectContaining({
        stopName: 'Pl. Catalunya',
        distance: null,
        status: SummaryStatus.OK,
        dataUpdatedAt: new Date(NOW),
      }),
    );
    // H6 leaves first (13:02), so it goes before V15 (13:04)
    expect(plCatalunya.lines.map((line) => line.routeId)).toEqual([H6, V15]);
    expect(plCatalunya.lines[0].departures).toEqual([
      {
        journeyId: encodeJourneyId('h6.2', '2026-12-11'),
        headsign: 'Mar',
        directionId: false,
        departureTime: new Date('2026-12-11T12:02:00Z'),
        minutesRemaining: 2,
        isRealtime: true,
        delayMinutes: 0,
      },
      {
        journeyId: encodeJourneyId('h6.1', '2026-12-11'),
        headsign: 'Mar',
        directionId: false,
        departureTime: new Date('2026-12-11T12:04:30Z'),
        minutesRemaining: 4,
        isRealtime: true,
        delayMinutes: 4,
      },
    ]);
    // departuresPerLine defaults to 3
    expect(
      plCatalunya.lines[1].departures.map((d) => d.minutesRemaining),
    ).toEqual([4, 12, 20]);
    expect(plCatalunya.lines[1].departures[0].isRealtime).toBe(false);
    expect(plCatalunya.lines[1].departures[0].delayMinutes).toBeNull();

    expect(sants.status).toBe(SummaryStatus.OK);
    expect(sants.lines).toEqual([]);
  });

  it('keeps the order of stops and leaves out unknown ones', async () => {
    stopsRepo.find.mockResolvedValue([stopA, stopB]);
    otpReturns({ 'tmb:2.100.1': [], 'renfe:71801': [] });

    const summary = await service.getSummary(
      summaryQuery({ stops: [STOP_B, UNKNOWN, STOP_A, STOP_B] }),
    );

    expect(stopsRepo.find).toHaveBeenCalledWith({
      relations: { agency: true },
      where: { stopId: In([STOP_B, UNKNOWN, STOP_A]) },
    });
    expect(summary.stops.map((stop) => stop.stopId)).toEqual([STOP_B, STOP_A]);
  });

  it('honours departuresPerLine', async () => {
    stopsRepo.find.mockResolvedValue([stopA]);
    otpReturns({ 'tmb:2.100.1': [v15At13()] });

    const summary = await service.getSummary(
      summaryQuery({ stops: [STOP_A], departuresPerLine: 1 }),
    );

    expect(summary.stops[0].lines[0].departures).toHaveLength(1);
  });

  it('leaves out departures cancelled in realtime', async () => {
    stopsRepo.find.mockResolvedValue([stopA]);
    otpReturns({
      'tmb:2.100.1': [
        pattern('tmb:V15', [
          stoptime('v15.1', at(13, 4), {
            realtime: true,
            realtimeState: 'CANCELED',
          }),
          stoptime('v15.2', at(13, 12)),
        ]),
      ],
    });

    const summary = await service.getSummary(summaryQuery({ stops: [STOP_A] }));

    expect(
      summary.stops[0].lines[0].departures.map((d) => d.journeyId),
    ).toEqual([encodeJourneyId('v15.2', '2026-12-11')]);
  });

  it('says where it goes by its last stop when the feed has no headsign', async () => {
    stopsRepo.find.mockResolvedValue([stopA]);
    otpReturns({
      'tmb:2.100.1': [
        {
          pattern: {
            route: { gtfsId: 'tmb:V15' },
            stops: [{ name: 'Pl. Catalunya' }, { name: 'Barceloneta' }],
          },
          stoptimes: [
            stoptime('v15.1', at(13, 4), {
              trip: {
                gtfsId: 'tmb:v15.1',
                directionId: '0',
                tripHeadsign: null,
              },
            }),
          ],
        },
      ],
    });

    const summary = await service.getSummary(summaryQuery({ stops: [STOP_A] }));

    expect(summary.stops[0].lines[0].departures[0].headsign).toBe(
      'Barceloneta',
    );
  });

  it('marks the stops of agencies without OTP as unavailable', async () => {
    stopsRepo.find.mockResolvedValue([stopA, stopC]);
    otpReturns({ 'tmb:2.100.1': [v15At13()] });

    const summary = await service.getSummary(
      summaryQuery({ stops: [STOP_A, STOP_C] }),
    );

    expect(graphql.mock.calls[0][1].ids).toEqual(['tmb:2.100.1']);
    expect(summary.stops[1]).toEqual(
      expect.objectContaining({
        stopId: STOP_C,
        status: SummaryStatus.UNAVAILABLE,
        dataUpdatedAt: null,
        lines: [],
      }),
    );
  });

  it('finds the nearest stops with their distance', async () => {
    const qb = {
      innerJoinAndSelect: jest.fn().mockReturnThis(),
      innerJoin: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      setParameters: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      getRawAndEntities: jest.fn().mockResolvedValue({
        entities: [stopA],
        raw: [{ stop_stop_id: STOP_A, distance: 123.4 }],
      }),
    };
    stopsRepo.createQueryBuilder.mockReturnValue(qb);
    otpReturns({ 'tmb:2.100.1': [v15At13()] });

    const summary = await service.getSummary(
      summaryQuery({ lat: 41.387, lon: 2.17, radius: 400, maxStops: 4 }),
    );

    expect(qb.setParameters).toHaveBeenCalledWith({
      lat: 41.387,
      lon: 2.17,
      radius: 400,
    });
    expect(qb.limit).toHaveBeenCalledWith(4);
    expect(summary.stops[0].distance).toBe(123);
    expect(summary.stops[0].lines[0].routeId).toBe(V15);
  });

  describe('performance', () => {
    it('asks OTP about 5 stops in one query', async () => {
      const five = [1, 2, 3, 4, 5].map((n) => ({
        ...stopA,
        stopId: `a1b2c3d4-0000-4000-8000-00000000010${n}`,
        sourceId: `2.100.${n}`,
      }));
      stopsRepo.find.mockResolvedValue(five);
      otpReturns(
        Object.fromEntries(five.map((s) => [`tmb:${s.sourceId}`, [v15At13()]])),
      );

      const summary = await service.getSummary(
        summaryQuery({ stops: five.map((s) => s.stopId) }),
      );

      expect(graphql).toHaveBeenCalledTimes(1);
      expect(stopsRepo.find).toHaveBeenCalledTimes(1);
      expect(routesRepo.find).toHaveBeenCalledTimes(1);
      expect(summary.stops).toHaveLength(5);
      expect(
        summary.stops.every((stop) => stop.lines[0]?.routeId === V15),
      ).toBe(true);
    });

    it('reuses an answer for 20 s, with the minutes counted from now', async () => {
      stopsRepo.find.mockResolvedValue([stopA]);
      otpReturns({ 'tmb:2.100.1': [v15At13()] });
      const query = summaryQuery({ stops: [STOP_A] });

      await service.getSummary(query);
      jest.advanceTimersByTime(SUMMARY_CACHE_TTL_MS - 1000);
      const cached = await service.getSummary(query);

      expect(graphql).toHaveBeenCalledTimes(1);
      // 13:00:19 → 13:04 is 3 whole minutes
      expect(cached.stops[0].lines[0].departures[0].minutesRemaining).toBe(3);
      expect(cached.generatedAt).toEqual(
        new Date(NOW + SUMMARY_CACHE_TTL_MS - 1000),
      );

      jest.advanceTimersByTime(1000);
      await service.getSummary(query);
      expect(graphql).toHaveBeenCalledTimes(2);
    });
  });

  describe('theoretical fallback', () => {
    it('shows timetable times as theoretical when realtime is off', async () => {
      // OTP without its realtime updaters: every call is scheduled only
      stopsRepo.find.mockResolvedValue([stopA]);
      otpReturns({ 'tmb:2.100.1': [v15At13()] });

      const summary = await service.getSummary(
        summaryQuery({ stops: [STOP_A] }),
      );

      const [stop] = summary.stops;
      expect(stop.status).toBe(SummaryStatus.OK);
      expect(stop.lines[0].departures).toEqual(
        [4, 12, 20].map((minutesRemaining) =>
          expect.objectContaining({
            minutesRemaining,
            isRealtime: false,
            delayMinutes: null,
          }),
        ),
      );
    });

    it('falls back to the last known timetable when every operator is down', async () => {
      stopsRepo.find.mockResolvedValue([stopA]);
      otpReturns({
        'tmb:2.100.1': [
          pattern('tmb:V15', [
            // Live at first: 5 minutes late
            stoptime('v15.1', at(13, 4), {
              realtime: true,
              realtimeState: 'UPDATED',
              realtimeDeparture: at(13, 9),
            }),
            stoptime('v15.2', at(13, 12)),
            stoptime('v15.3', at(13, 20)),
            stoptime('v15.4', at(13, 28)),
          ]),
        ],
      });
      const query = summaryQuery({ stops: [STOP_A] });
      await service.getSummary(query);

      // 13:05: OTP and every operator are down
      jest.advanceTimersByTime(5 * 60 * 1000);
      otpIsDown();
      const summary = await service.getSummary(query);

      const [stop] = summary.stops;
      expect(stop.status).toBe(SummaryStatus.SCHEDULE_FALLBACK);
      expect(stop.dataUpdatedAt).toEqual(new Date(NOW));
      // The 13:04 departure is gone by the timetable, the rest are theoretical
      expect(stop.lines[0].departures).toEqual([
        expect.objectContaining({
          journeyId: encodeJourneyId('v15.2', '2026-12-11'),
          minutesRemaining: 7,
          isRealtime: false,
          delayMinutes: null,
        }),
        expect.objectContaining({ minutesRemaining: 15, isRealtime: false }),
        expect.objectContaining({ minutesRemaining: 23, isRealtime: false }),
      ]);
    });

    it('does not fail without any timetable to fall back on', async () => {
      stopsRepo.find.mockResolvedValue([stopA, stopB]);
      otpIsDown();

      const summary = await service.getSummary(
        summaryQuery({ stops: [STOP_A, STOP_B] }),
      );

      expect(summary.stops).toEqual([
        expect.objectContaining({
          stopId: STOP_A,
          status: SummaryStatus.UNAVAILABLE,
          lines: [],
        }),
        expect.objectContaining({
          stopId: STOP_B,
          status: SummaryStatus.UNAVAILABLE,
          lines: [],
        }),
      ]);
    });

    it('does not use a timetable older than 3 h', async () => {
      stopsRepo.find.mockResolvedValue([stopA]);
      otpReturns({ 'tmb:2.100.1': [v15At13()] });
      const query = summaryQuery({ stops: [STOP_A] });
      await service.getSummary(query);

      jest.advanceTimersByTime(SUMMARY_FALLBACK_MAX_AGE_MS);
      otpIsDown();
      const summary = await service.getSummary(query);

      expect(summary.stops[0].status).toBe(SummaryStatus.UNAVAILABLE);
    });

    it('does not wait for an OTP that does not answer', async () => {
      stopsRepo.find.mockResolvedValue([stopA]);
      otpReturns({ 'tmb:2.100.1': [v15At13()] });
      const query = summaryQuery({ stops: [STOP_A] });
      await service.getSummary(query);

      jest.advanceTimersByTime(SUMMARY_CACHE_TTL_MS);
      graphql.mockReturnValue(new Promise(() => {}));
      const pending = service.getSummary(query);
      await jest.advanceTimersByTimeAsync(SUMMARY_OTP_TIMEOUT_MS);
      const summary = await pending;

      expect(summary.stops[0].status).toBe(SummaryStatus.SCHEDULE_FALLBACK);
      expect(summary.stops[0].lines[0].departures[0].minutesRemaining).toBe(3);
    });
  });
});
