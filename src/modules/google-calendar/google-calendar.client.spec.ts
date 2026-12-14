import type { ConfigService } from '@nestjs/config';
import { TPlatform } from '../../database/enums';
import {
  GOOGLE_EVENTS_URL,
  GOOGLE_REVOKE_URL,
  GOOGLE_TOKEN_URL,
  GoogleApiError,
  GoogleCalendarClient,
} from './google-calendar.client';
import type { GoogleEvent } from './helpers/trip-event.helper';

const EVENT = { summary: 'Feina' } as GoogleEvent;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status });

const idToken = (claims: object) =>
  `header.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.sign`;

const clientWith = (env: object = {}) => {
  const values: Record<string, unknown> = {
    GOOGLE_CLIENT_IDS: ['web-id', 'other-id'],
    GOOGLE_CLIENT_SECRET: 'secret',
    ...env,
  };
  return new GoogleCalendarClient({
    get: (key: string) => values[key],
  } as unknown as ConfigService<never, true>);
};

describe('GoogleCalendarClient', () => {
  const client = clientWith();
  let fetchMock: jest.SpyInstance;

  /** Method, URL and body of each request. */
  const sent = () =>
    (fetchMock.mock.calls as [string, RequestInit][]).map(([url, init]) => [
      init.method,
      url,
      init.body instanceof URLSearchParams
        ? Object.fromEntries(init.body)
        : init.body && JSON.parse(init.body as string),
    ]);

  beforeEach(() => {
    fetchMock = jest.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('is configured with a client ID and its secret', () => {
    expect(client.isConfigured()).toBe(true);
    expect(clientWith({ GOOGLE_CLIENT_IDS: [] }).isConfigured()).toBe(false);
    expect(clientWith({ GOOGLE_CLIENT_SECRET: '' }).isConfigured()).toBe(false);
  });

  it.each([
    [TPlatform.WEB, 'postmessage'],
    [TPlatform.ANDROID, ''],
    [TPlatform.IOS, ''],
  ])('exchanges a code of %s', async (platform, redirectUri) => {
    fetchMock.mockResolvedValue(
      json(200, {
        access_token: 'access',
        refresh_token: 'refresh',
        scope: 'openid calendar',
        id_token: idToken({ email: 'marta@gmail.com' }),
      }),
    );

    await expect(client.exchangeCode('code', platform)).resolves.toEqual({
      accessToken: 'access',
      refreshToken: 'refresh',
      scopes: ['openid', 'calendar'],
      account: 'marta@gmail.com',
    });
    expect(sent()).toEqual([
      [
        'POST',
        GOOGLE_TOKEN_URL,
        {
          grant_type: 'authorization_code',
          code: 'code',
          redirect_uri: redirectUri,
          client_id: 'web-id',
          client_secret: 'secret',
        },
      ],
    ]);
  });

  it.each([undefined, 'not-a-jwt', idToken({})])(
    'gives no account with the ID token %p',
    async (token) => {
      fetchMock.mockResolvedValue(
        json(200, { access_token: 'access', id_token: token }),
      );

      await expect(
        client.exchangeCode('code', TPlatform.WEB),
      ).resolves.toMatchObject({ account: null, refreshToken: undefined });
    },
  );

  it('refreshes and revokes the access', async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(json(200, { access_token: 'new' })),
    );

    await expect(client.refresh('refresh')).resolves.toBe('new');
    await client.revoke('refresh');
    expect(sent()).toEqual([
      [
        'POST',
        GOOGLE_TOKEN_URL,
        expect.objectContaining({
          grant_type: 'refresh_token',
          refresh_token: 'refresh',
        }),
      ],
      ['POST', GOOGLE_REVOKE_URL, { token: 'refresh' }],
    ]);
  });

  it('tells the OAuth error, without any token', async () => {
    fetchMock.mockResolvedValue(
      json(400, { error: 'invalid_grant', error_description: 'refresh' }),
    );

    const error = await client.refresh('refresh').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GoogleApiError);
    expect(error).toMatchObject({ status: 400, code: 'invalid_grant' });
    expect(String(error)).toBe('Error: Google answered 400 (invalid_grant)');
  });

  it('fails if Google does not answer, or not with a token', async () => {
    fetchMock.mockRejectedValueOnce(new Error('timeout'));
    await expect(client.refresh('refresh')).rejects.toMatchObject({
      status: 0,
    });

    fetchMock.mockResolvedValueOnce(new Response('<html>', { status: 200 }));
    await expect(client.refresh('refresh')).rejects.toThrow(GoogleApiError);
  });

  it('updates an event that exists', async () => {
    fetchMock.mockResolvedValue(json(200, {}));

    await client.saveEvent('access', 'id', EVENT);

    expect(sent()).toEqual([['PUT', `${GOOGLE_EVENTS_URL}/id`, EVENT]]);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer access',
        }) as unknown,
      }),
    );
  });

  it('creates an event that does not', async () => {
    fetchMock
      .mockResolvedValueOnce(json(404, { error: { code: 404 } }))
      .mockResolvedValueOnce(json(200, {}));

    await client.saveEvent('access', 'id', EVENT);

    expect(sent()[1]).toEqual([
      'POST',
      GOOGLE_EVENTS_URL,
      { id: 'id', ...EVENT },
    ]);
  });

  it.each([204, 404, 410])('takes a %s as a deleted event', async (status) => {
    fetchMock.mockResolvedValue(new Response(null, { status }));

    await expect(client.deleteEvent('access', 'id')).resolves.toBeUndefined();
    expect(sent()).toEqual([['DELETE', `${GOOGLE_EVENTS_URL}/id`, undefined]]);
  });

  it('fails on any other answer', async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(json(403, { error: { code: 403 } })),
    );

    await expect(client.saveEvent('access', 'id', EVENT)).rejects.toThrow(
      GoogleApiError,
    );
    await expect(client.deleteEvent('access', 'id')).rejects.toThrow(
      GoogleApiError,
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
