import type { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../config/env.validation';
import { TramApiService } from './tram-api.service';

const FEED_BYTES = new Uint8Array([10, 2, 8, 1]);

function config(
  clientId = 'id',
  clientSecret = 'secret',
): ConfigService<EnvironmentVariables, true> {
  const values: Record<string, string> = {
    TRAM_CLIENT_ID: clientId,
    TRAM_CLIENT_SECRET: clientSecret,
  };
  return { get: (name: string) => values[name] } as unknown as ConfigService<
    EnvironmentVariables,
    true
  >;
}

const tokenResponse = (token: string) =>
  new Response(JSON.stringify({ access_token: token, expires_in: 3600 }));
const feedResponse = () => new Response(FEED_BYTES);

describe('TramApiService', () => {
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    fetchMock = jest.spyOn(global, 'fetch');
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  /** The URL and Authorization header of every call made. */
  const calls = () =>
    fetchMock.mock.calls.map(([url, init]: [string, RequestInit]) => ({
      url,
      auth: (init.headers as Record<string, string> | undefined)?.Authorization,
    }));

  it('is not configured without credentials', () => {
    expect(new TramApiService(config('', '')).isConfigured()).toBe(false);
    expect(new TramApiService(config()).isConfigured()).toBe(true);
  });

  it('asks for a token, then for the feed of the network with it', async () => {
    fetchMock
      .mockResolvedValueOnce(tokenResponse('t1'))
      .mockResolvedValueOnce(feedResponse());

    const bytes = await new TramApiService(config()).fetchFeed(
      'trip-updates',
      2,
    );

    expect(bytes).toEqual(FEED_BYTES);
    expect(calls()).toEqual([
      { url: 'https://opendata.tram.cat/connect/token', auth: undefined },
      {
        url: 'https://opendata.tram.cat/api/v1/gtfsrealtime?networkId=2',
        auth: 'Bearer t1',
      },
    ]);
    const body = (fetchMock.mock.calls[0][1] as RequestInit)
      .body as URLSearchParams;
    expect(Object.fromEntries(body)).toEqual({
      grant_type: 'client_credentials',
      client_id: 'id',
      client_secret: 'secret',
    });
  });

  it('does not follow redirects when asking for the token', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));

    await expect(
      new TramApiService(config()).fetchFeed('trip-updates', 1),
    ).rejects.toThrow('fetch failed');

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.redirect).toBe('error');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('asks for the alerts as protobuf', async () => {
    fetchMock
      .mockResolvedValueOnce(tokenResponse('t1'))
      .mockResolvedValueOnce(feedResponse());

    await new TramApiService(config()).fetchFeed('alerts', 1);

    const [url, init] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(url).toBe(
      'https://opendata.tram.cat/api/v1/GtfsRealtimeAlerts?networkId=1',
    );
    expect(init.headers).toMatchObject({ Accept: 'application/x-protobuf' });
  });

  it('reuses the token until it is about to expire', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-14T10:00:00Z') });
    fetchMock
      .mockResolvedValueOnce(tokenResponse('t1'))
      .mockResolvedValueOnce(feedResponse())
      .mockResolvedValueOnce(feedResponse())
      .mockResolvedValueOnce(tokenResponse('t2'))
      .mockResolvedValueOnce(feedResponse());
    const api = new TramApiService(config());

    await api.fetchFeed('trip-updates', 1);
    jest.setSystemTime(new Date('2026-12-14T10:58:00Z'));
    await api.fetchFeed('trip-updates', 1);
    // Less than a minute left: renewed
    jest.setSystemTime(new Date('2026-12-14T10:59:30Z'));
    await api.fetchFeed('trip-updates', 1);

    expect(calls().map((call) => call.auth)).toEqual([
      undefined,
      'Bearer t1',
      'Bearer t1',
      undefined,
      'Bearer t2',
    ]);
  });

  it('shares one token request between concurrent calls', async () => {
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(
        url.endsWith('/connect/token') ? tokenResponse('t1') : feedResponse(),
      ),
    );
    const api = new TramApiService(config());

    await Promise.all([
      api.fetchFeed('trip-updates', 1),
      api.fetchFeed('trip-updates', 2),
    ]);

    const tokenCalls = calls().filter((call) =>
      call.url.endsWith('/connect/token'),
    );
    expect(tokenCalls).toHaveLength(1);
  });

  it('gets a new token and retries once on a 401', async () => {
    fetchMock
      .mockResolvedValueOnce(tokenResponse('t1'))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(tokenResponse('t2'))
      .mockResolvedValueOnce(feedResponse());

    const bytes = await new TramApiService(config()).fetchFeed(
      'trip-updates',
      1,
    );

    expect(bytes).toEqual(FEED_BYTES);
    expect(calls().map((call) => call.auth)).toEqual([
      undefined,
      'Bearer t1',
      undefined,
      'Bearer t2',
    ]);
  });

  it('fails on an error without the credentials in the message', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 400 }));

    const error = await new TramApiService(config())
      .fetchFeed('trip-updates', 1)
      .catch((caught: Error) => caught);

    expect(error).toBeInstanceOf(Error);
    expect(String(error)).toContain('400');
    expect(String(error)).not.toContain('secret');
  });

  it('fails when TRAM answers the feed with an error', async () => {
    fetchMock
      .mockResolvedValueOnce(tokenResponse('t1'))
      .mockResolvedValueOnce(new Response(null, { status: 500 }));

    await expect(
      new TramApiService(config()).fetchFeed('trip-updates', 1),
    ).rejects.toThrow('500');
  });
});
