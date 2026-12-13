import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { StopRoute } from '../../database/entities/gtfs/stop-route.entity';
import { OtpService } from '../otp/otp.service';
import { DelayCollectorService } from './delay-collector.service';
import { DelayHistoryService } from './delay-history.service';

// Monday 14 Dec 2026, 00:00 in Barcelona
const SERVICE_DAY = Date.UTC(2026, 11, 13, 23) / 1000;
const AT_8 = 8 * 3600;

const row = {
  stopId: 'stop',
  routeId: 'l3',
  stop: { sourceId: '1.213' },
  route: { sourceId: '1.3', agency: { otpFeedId: 'tmb' } },
};

function stoptime(delay: number, overrides: Record<string, unknown> = {}) {
  return {
    serviceDay: SERVICE_DAY,
    scheduledDeparture: AT_8,
    realtimeDeparture: AT_8 + delay,
    realtime: true,
    realtimeState: 'UPDATED',
    stopPosition: 4,
    trip: { gtfsId: 'tmb:trip' },
    ...overrides,
  };
}

describe('DelayCollectorService', () => {
  let service: DelayCollectorService;
  const find = jest.fn();
  const graphql = jest.fn();
  const append = jest.fn();
  let enabled: boolean;

  /** Runs a check at 08:00 plus `seconds`, when OTP knows `stoptimes`. */
  async function checkAt(seconds: number, ...stoptimes: unknown[]) {
    jest.setSystemTime((SERVICE_DAY + AT_8 + seconds) * 1000);
    graphql.mockResolvedValueOnce({
      stops: [
        null,
        {
          gtfsId: 'tmb:1.213',
          stoptimesForPatterns: [
            { pattern: { route: { gtfsId: 'tmb:1.3' } }, stoptimes },
            // A line that is not ours
            {
              pattern: { route: { gtfsId: 'tmb:9.9' } },
              stoptimes: [stoptime(0)],
            },
          ],
        },
      ],
    });
    append.mockClear();
    await service.collect();
    return append.mock.calls[0]?.[0] as unknown[] | undefined;
  }

  beforeEach(async () => {
    jest.resetAllMocks();
    jest.useFakeTimers();
    enabled = true;
    find.mockResolvedValue([row]);
    const moduleRef = await Test.createTestingModule({
      providers: [
        DelayCollectorService,
        { provide: ConfigService, useValue: { get: () => enabled } },
        { provide: getRepositoryToken(StopRoute), useValue: { find } },
        { provide: OtpService, useValue: { graphql } },
        { provide: DelayHistoryService, useValue: { append } },
      ],
    }).compile();
    service = moduleRef.get(DelayCollectorService);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('saves a departure once, with its last prediction', async () => {
    expect(await checkAt(0, stoptime(60))).toEqual([]);
    expect(await checkAt(120, stoptime(190))).toEqual([]);
    expect(await checkAt(240)).toEqual([
      expect.objectContaining({
        routeId: 'l3',
        stopId: 'stop',
        scheduledAt: new Date('2026-12-14T07:00:00Z'),
        delaySeconds: 190,
      }),
    ]);
    expect(await checkAt(360)).toEqual([]);
    // Lines and stops are read once
    expect(find).toHaveBeenCalledTimes(1);
  });

  it('asks for the departures of the next minutes', async () => {
    await checkAt(0);
    expect(graphql).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        ids: ['tmb:1.213'],
        startTime: SERVICE_DAY + AT_8,
        timeRange: 300,
      }),
    );
  });

  it('does not save one that is gone before its time', async () => {
    await checkAt(0, stoptime(280));
    expect(await checkAt(120)).toEqual([]);
  });

  it.each([
    ['without realtime', { realtime: false }],
    ['cancelled', { realtimeState: 'CANCELED' }],
    ['with an impossible delay', { realtimeDeparture: AT_8 + 4000 }],
  ])('does not save one %s', async (_name, overrides) => {
    await checkAt(0, stoptime(60));
    await checkAt(120, stoptime(0, overrides));
    expect(await checkAt(240)).toEqual([]);
  });

  it('keeps following the departures when OTP fails', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    await checkAt(0, stoptime(60));
    graphql.mockRejectedValueOnce(new Error('down'));
    await service.collect();
    expect(warn).toHaveBeenCalled();
    expect(await checkAt(240)).toHaveLength(1);
  });

  it('does nothing when it is turned off', async () => {
    enabled = false;
    await service.collect();
    expect(find).not.toHaveBeenCalled();
    expect(graphql).not.toHaveBeenCalled();
  });
});
