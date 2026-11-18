import { generateKeyPairSync, type KeyObject } from 'node:crypto';
import { JwtSigner } from '@nestjs/authentication';
import {
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../config/env.validation';
import {
  GOOGLE_ISSUER,
  GOOGLE_JWKS_URL,
  GoogleIdTokenService,
} from './google-id-token.service';

const WEB_CLIENT_ID = 'web-client.apps.googleusercontent.com';
const IOS_CLIENT_ID = 'ios-client.apps.googleusercontent.com';
const KID = 'google-test-key';

// Stands in for Google's signing key: its public half is served as the JWKS
const google = generateKeyPairSync('rsa', { modulusLength: 2048 });
const otherKey = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwks = {
  keys: [
    {
      ...google.publicKey.export({ format: 'jwk' }),
      kid: KID,
      alg: 'RS256',
      use: 'sig',
    },
  ],
};

const claims = {
  sub: '110169484474386276334',
  email: 'Marta.Vila@gmail.com',
  email_verified: true,
  given_name: 'Marta',
  name: 'Marta Vila',
};

interface TokenOptions {
  key?: KeyObject;
  issuer?: string;
  audience?: string;
  now?: () => number;
}

/** An ID token as Google signs it, with `claims` unless overridden. */
function googleToken(
  overrides: Record<string, unknown> = {},
  {
    key = google.privateKey,
    issuer = GOOGLE_ISSUER,
    audience = WEB_CLIENT_ID,
    now,
  }: TokenOptions = {},
): string {
  return new JwtSigner({
    key,
    kid: KID,
    issuer,
    audience,
    ttl: '1h',
    now,
  }).sign({ ...claims, ...overrides });
}

function serviceWith(clientIds: string[]): GoogleIdTokenService {
  const config = { get: jest.fn().mockReturnValue(clientIds) };
  return new GoogleIdTokenService(
    config as unknown as ConfigService<EnvironmentVariables, true>,
  );
}

describe('GoogleIdTokenService', () => {
  const serveJwks = () =>
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => Promise.resolve(Response.json(jwks)));
  let fetchMock: ReturnType<typeof serveJwks>;

  beforeEach(() => {
    fetchMock = serveJwks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns the account of a valid token, with the email in lowercase', async () => {
    await expect(
      serviceWith([WEB_CLIENT_ID]).verify(googleToken()),
    ).resolves.toEqual({
      sub: '110169484474386276334',
      email: 'marta.vila@gmail.com',
      name: 'Marta',
    });
    expect(fetchMock).toHaveBeenCalledWith(GOOGLE_JWKS_URL, expect.any(Object));
  });

  it('accepts a token for any of the client IDs', async () => {
    const service = serviceWith([WEB_CLIENT_ID, IOS_CLIENT_ID]);

    await expect(
      service.verify(googleToken({}, { audience: IOS_CLIENT_ID })),
    ).resolves.toMatchObject({ sub: claims.sub });
  });

  it('takes the full name without a first name, and no name without either', async () => {
    const service = serviceWith([WEB_CLIENT_ID]);

    await expect(
      service.verify(googleToken({ given_name: undefined })),
    ).resolves.toMatchObject({ name: 'Marta Vila' });
    await expect(
      service.verify(googleToken({ given_name: undefined, name: undefined })),
    ).resolves.toMatchObject({ name: undefined });
  });

  it.each<[string, TokenOptions]>([
    ['another app', { audience: 'other-app.apps.googleusercontent.com' }],
    ['another issuer', { issuer: 'https://accounts.example.com' }],
    ['another key', { key: otherKey.privateKey }],
    // Issued 2 h ago with a 1 h lifetime: expired 1 h ago
    ['an expired one', { now: () => Date.now() - 2 * 60 * 60 * 1000 }],
  ])('throws UnauthorizedException for a token of %s', async (_, options) => {
    await expect(
      serviceWith([WEB_CLIENT_ID]).verify(googleToken({}, options)),
    ).rejects.toThrow(new UnauthorizedException('Invalid Google token'));
  });

  it('throws UnauthorizedException for a token without an email', async () => {
    await expect(
      serviceWith([WEB_CLIENT_ID]).verify(googleToken({ email: undefined })),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('throws ForbiddenException when Google has not verified the email', async () => {
    await expect(
      serviceWith([WEB_CLIENT_ID]).verify(
        googleToken({ email_verified: false }),
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('throws ServiceUnavailableException without client IDs', async () => {
    await expect(serviceWith([]).verify(googleToken())).rejects.toThrow(
      ServiceUnavailableException,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('lets an outage of Google keys through, not as a 401', async () => {
    fetchMock.mockRejectedValue(new Error('getaddrinfo ENOTFOUND'));

    const error: unknown = await serviceWith([WEB_CLIENT_ID])
      .verify(googleToken())
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(UnauthorizedException);
  });
});
