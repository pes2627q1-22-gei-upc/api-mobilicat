import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { APROP_ESTIMATE_PATH, ApropClient } from './aprop.client';
import { CongestionLevel } from './enums/congestion-level.enum';
import type { ApropEstimateRequest } from './interfaces/aprop-api.interface';
import type { CongestionLocation } from './interfaces/congestion.interface';

const KEY = 'test-key';
const BASE_URL = 'https://aprop.test';

const TIMEFRAME = {
  start: new Date('2026-12-11T18:05:00Z'),
  end: new Date('2026-12-11T18:40:00Z'),
};

const at = (id: string, latitude = 41.3871, longitude = 2.1701) => ({
  id,
  latitude,
  longitude,
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

/** Answers every location with a factor of 0.85, as AProp! would. */
const answerAll = (factor = 0.85) =>
  jest.fn((_url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string) as ApropEstimateRequest;
    return Promise.resolve(
      json(200, {
        results: body.locations.map(({ id, latitude, longitude }) => ({
          id,
          latitude,
          longitude,
          congestion_factor: factor,
          level: 'HIGH',
          events_count: 4,
        })),
      }),
    );
  });

describe('ApropClient', () => {
  let fetchMock: jest.SpyInstance;
  let warn: jest.SpyInstance;

  const clientWith = async (env: Record<string, unknown> = {}) => {
    const values: Record<string, unknown> = {
      APROP_BASE_URL: BASE_URL,
      APROP_API_KEY: KEY,
      APROP_TIMEOUT_MS: 2000,
      APROP_CACHE_TTL_S: 600,
      ...env,
    };
    const moduleRef = await Test.createTestingModule({
      providers: [
        ApropClient,
        { provide: ConfigService, useValue: { get: (k: string) => values[k] } },
      ],
    }).compile();
    return moduleRef.get(ApropClient);
  };

  const sentBodies = () =>
    fetchMock.mock.calls.map(
      ([, init]) =>
        JSON.parse(
          (init as RequestInit).body as string,
        ) as ApropEstimateRequest,
    );

  beforeEach(() => {
    fetchMock = jest.spyOn(globalThis, 'fetch');
    warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('posts snake_case with the key header and maps the answer', async () => {
    fetchMock.mockImplementation(answerAll());
    const client = await clientWith();

    const estimates = await client.estimate([at('punt_1')], TIMEFRAME);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE_URL}${APROP_ESTIMATE_PATH}`);
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ 'X-API-Key': KEY });
    expect(sentBodies()[0]).toEqual({
      timeframe: {
        start_time: '2026-12-11T18:00:00.000Z',
        end_time: '2026-12-11T18:45:00.000Z',
      },
      locations: [
        { id: 'punt_1', latitude: 41.3871, longitude: 2.1701, radius_km: 1 },
      ],
    });
    expect(estimates.get('punt_1')).toEqual({
      factor: 0.85,
      level: CongestionLevel.HIGH,
      eventsCount: 4,
    });
  });

  it('is off without a key and never calls AProp!', async () => {
    const client = await clientWith({ APROP_API_KEY: '' });

    expect(client.isConfigured()).toBe(false);
    await expect(client.estimate([at('a')], TIMEFRAME)).resolves.toEqual(
      new Map(),
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not call AProp! without places', async () => {
    const client = await clientWith();
    await expect(client.estimate([], TIMEFRAME)).resolves.toEqual(new Map());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['a 401', () => Promise.resolve(json(401, { error: 'Invalid API key' }))],
    ['a 503', () => Promise.resolve(json(503, { error: 'not configured' }))],
    [
      'a 500 without JSON',
      () => Promise.resolve(new Response('boom', { status: 500 })),
    ],
    ['a broken body', () => Promise.resolve(json(200, { foo: [] }))],
    ['a network error', () => Promise.reject(new TypeError('fetch failed'))],
    [
      'a timeout',
      () =>
        Promise.reject(
          new DOMException('The operation timed out', 'TimeoutError'),
        ),
    ],
  ])('answers no data and warns after %s', async (_case, answer) => {
    fetchMock.mockImplementation(answer);
    const client = await clientWith();

    await expect(client.estimate([at('a')], TIMEFRAME)).resolves.toEqual(
      new Map(),
    );
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).not.toContain(KEY);
  });

  it('says why AProp! refused', async () => {
    fetchMock.mockResolvedValue(json(401, { error: 'Invalid API key' }));
    const client = await clientWith();

    await client.estimate([at('a')], TIMEFRAME);

    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('401: Invalid API key'),
    );
  });

  it('passes the timeout to fetch', async () => {
    fetchMock.mockImplementation(answerAll());
    const timeout = jest.spyOn(AbortSignal, 'timeout');
    const client = await clientWith({ APROP_TIMEOUT_MS: 1234 });

    await client.estimate([at('a')], TIMEFRAME);

    expect(timeout).toHaveBeenCalledWith(1234);
  });

  it('asks once for places at the same spot and answers every id', async () => {
    fetchMock.mockImplementation(answerAll());
    const client = await clientWith();

    const estimates = await client.estimate(
      [
        at('it0_board_0'),
        at('it1_board_0', 41.38711, 2.17009),
        at('far', 41.4),
      ],
      TIMEFRAME,
    );

    expect(sentBodies()[0].locations.map((l) => l.id)).toEqual([
      'it0_board_0',
      'far',
    ]);
    expect([...estimates.keys()].sort()).toEqual([
      'far',
      'it0_board_0',
      'it1_board_0',
    ]);
  });

  it('reuses cached answers within the TTL and the same slot', async () => {
    fetchMock.mockImplementation(answerAll());
    const client = await clientWith();

    await client.estimate([at('a')], TIMEFRAME);
    const again = await client.estimate([at('b')], {
      start: new Date('2026-12-11T18:10:00Z'),
      end: new Date('2026-12-11T18:44:00Z'),
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(again.get('b')?.factor).toBe(0.85);
  });

  it('asks again once the TTL is over', async () => {
    fetchMock.mockImplementation(answerAll());
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const client = await clientWith({ APROP_CACHE_TTL_S: 60 });

    await client.estimate([at('a')], TIMEFRAME);
    now.mockReturnValue(1_000_000 + 61_000);
    await client.estimate([at('a')], TIMEFRAME);

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not cache with a TTL of 0', async () => {
    fetchMock.mockImplementation(answerAll());
    const client = await clientWith({ APROP_CACHE_TTL_S: 0 });

    await client.estimate([at('a')], TIMEFRAME);
    await client.estimate([at('a')], TIMEFRAME);

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not cache failures', async () => {
    fetchMock.mockResolvedValueOnce(json(500, { error: 'boom' }));
    fetchMock.mockImplementation(answerAll());
    const client = await clientWith();

    await client.estimate([at('a')], TIMEFRAME);
    const retry = await client.estimate([at('a')], TIMEFRAME);

    expect(retry.size).toBe(1);
  });

  it('splits more than 100 places in batches of 100', async () => {
    fetchMock.mockImplementation(answerAll());
    const client = await clientWith();
    const places: CongestionLocation[] = Array.from({ length: 230 }, (_, i) =>
      at(`p${i}`, 41 + i * 0.001),
    );

    const estimates = await client.estimate(places, TIMEFRAME);

    expect(sentBodies().map((body) => body.locations.length)).toEqual([
      100, 100, 30,
    ]);
    expect(estimates.size).toBe(230);
  });

  it('keeps the answers of the batches that worked', async () => {
    fetchMock.mockImplementationOnce(answerAll());
    fetchMock.mockResolvedValueOnce(json(500, { error: 'boom' }));
    const client = await clientWith();
    const places = Array.from({ length: 150 }, (_, i) =>
      at(`p${i}`, 41 + i * 0.001),
    );

    const estimates = await client.estimate(places, TIMEFRAME);

    expect(estimates.size).toBe(100);
  });
});
