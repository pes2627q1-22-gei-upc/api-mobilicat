import {
  AuthenticationModule,
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
  TokenService,
} from '@nestjs/authentication';
import {
  type INestApplication,
  Injectable,
  ServiceUnavailableException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import { App } from 'supertest/types';
import type { User } from '../../database/entities/user/user.entity';
import { GeocodingController } from './geocoding.controller';
import { GeocodingService } from './geocoding.service';
import { GEOCODING_THROTTLE } from './geocoding.throttle';

const marta = {
  userId: '6f1c2e3d-0000-4000-8000-000000000001',
  nickname: 'marta.vila',
} as User;
const pau = {
  userId: '6f1c2e3d-0000-4000-8000-000000000002',
  nickname: 'pau.roca',
} as User;
const EMPTY = { results: [], attribution: '© Fake' };

// Same verification as JwtAuthProvider, with the users in memory
@Injectable()
class TestJwtAuth extends JwtBearerProvider<User> {
  constructor(registry: AuthenticationRegistry) {
    super();
    registry.registerProvider(this);
  }

  protected validate({ sub }: JwtClaims): User | null {
    return [marta, pau].find((user) => user.userId === sub) ?? null;
  }
}

describe('GeocodingController', () => {
  let app: INestApplication<App>;
  const tokens = new Map<User, string>();
  const service = {
    autocomplete: jest.fn(),
    search: jest.fn(),
    reverse: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    // A new app per test, so each one starts with no request counted
    const moduleRef = await Test.createTestingModule({
      imports: [
        AuthenticationModule.forRoot({
          globalGuard: false,
          accessToken: { key: 'test-secret-of-at-least-32-characters' },
          refreshToken: false,
        }),
        ThrottlerModule.forRoot(GEOCODING_THROTTLE),
      ],
      controllers: [GeocodingController],
      providers: [
        TestJwtAuth,
        { provide: GeocodingService, useValue: service },
      ],
    }).compile();

    app = moduleRef.createNestApplication({ logger: false });
    // The same pipe as setup-app.ts
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
    for (const user of [marta, pau]) {
      tokens.set(
        user,
        (await app.get(TokenService).issue(user.userId)).accessToken,
      );
    }
  });

  afterEach(async () => {
    await app?.close();
  });

  const http = () => request(app.getHttpServer());
  const auth = (user = marta) => ({
    Authorization: `Bearer ${tokens.get(user)}`,
  });

  it.each(['autocomplete', 'search', 'reverse'] as const)(
    'answers 401 to /geocoding/%s without a token',
    async (operation) => {
      await http()
        .get(`/geocoding/${operation}`)
        .query({ q: 'sants', lat: 41.4, lon: 2.17 })
        .expect(401);
      expect(service[operation]).not.toHaveBeenCalled();
    },
  );

  it('autocompletes with the converted query', async () => {
    service.autocomplete.mockResolvedValue(EMPTY);

    await http()
      .get('/geocoding/autocomplete')
      .query({ q: 'sants', lat: '41.38', lon: '2.14', types: 'PLACE' })
      .set(auth())
      .expect(200, EMPTY);
    expect(service.autocomplete).toHaveBeenCalledWith({
      q: 'sants',
      lat: 41.38,
      lon: 2.14,
      limit: 5,
      types: ['PLACE'],
    });
  });

  it('searches', async () => {
    service.search.mockResolvedValue(EMPTY);

    await http()
      .get('/geocoding/search')
      .query({ q: 'sagrada familia', limit: 20 })
      .set(auth())
      .expect(200, EMPTY);
    expect(service.search).toHaveBeenCalledWith({
      q: 'sagrada familia',
      limit: 20,
    });
  });

  it('reverse geocodes a point', async () => {
    service.reverse.mockResolvedValue(EMPTY);

    await http()
      .get('/geocoding/reverse')
      .query({ lat: '41.4036', lon: '2.1744' })
      .set(auth())
      .expect(200, EMPTY);
    expect(service.reverse).toHaveBeenCalledWith({
      lat: 41.4036,
      lon: 2.1744,
      radius: 1000,
      limit: 1,
    });
  });

  it.each([
    ['/geocoding/autocomplete', { q: 'ab' }],
    ['/geocoding/search', { q: 'sants', lat: '41.4' }],
    ['/geocoding/reverse', { lat: '40.4168', lon: '-3.7038' }],
  ])('answers 400 to an invalid query to %s', async (path, query) => {
    await http().get(path).query(query).set(auth()).expect(400);
  });

  it('passes on the 503 of the provider', async () => {
    service.search.mockRejectedValue(
      new ServiceUnavailableException('Geocoding service is not reachable'),
    );

    await http()
      .get('/geocoding/search')
      .query({ q: 'sants' })
      .set(auth())
      .expect(503);
  });

  it('shares one limit between the three endpoints', async () => {
    service.autocomplete.mockResolvedValue(EMPTY);
    service.search.mockResolvedValue(EMPTY);
    service.reverse.mockResolvedValue(EMPTY);
    const call = (path: string, user = marta) =>
      http()
        .get(`/geocoding/${path}`)
        .query({ q: 'sants', lat: 41.4, lon: 2.17 })
        .set(auth(user));

    for (let i = 0; i < 4; i++) await call('autocomplete').expect(200);
    for (let i = 0; i < 3; i++) await call('search').expect(200);
    for (let i = 0; i < 3; i++) await call('reverse').expect(200);
    for (const path of ['autocomplete', 'search', 'reverse']) {
      await call(path).expect(429);
    }
    await call('reverse', pau).expect(200);
  });

  it('answers 429 past 10 requests a second, counting each user apart', async () => {
    service.autocomplete.mockResolvedValue(EMPTY);
    const autocomplete = (user: User) =>
      http()
        .get('/geocoding/autocomplete')
        .query({ q: 'sants' })
        .set(auth(user));

    for (let i = 0; i < 10; i++) await autocomplete(marta).expect(200);
    await autocomplete(marta).expect(429);
    await autocomplete(pau).expect(200);
    expect(service.autocomplete).toHaveBeenCalledTimes(11);
  });
});
