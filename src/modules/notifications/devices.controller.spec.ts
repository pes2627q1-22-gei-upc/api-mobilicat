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
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import type { User } from '../../database/entities/user/user.entity';
import { DevicesController } from './devices.controller';
import { DevicesService } from './devices.service';

const marta = { userId: '6f1c2e3d-0000-4000-8000-000000000001' } as User;
// Real tokens have a colon
const TOKEN = 'cX1_a-b:APA91bH';
const PATH = `/me/devices/${encodeURIComponent(TOKEN)}`;

// Same verification as JwtAuthProvider, with the user in memory
@Injectable()
class TestJwtAuth extends JwtBearerProvider<User> {
  constructor(registry: AuthenticationRegistry) {
    super();
    registry.registerProvider(this);
  }

  protected validate({ sub }: JwtClaims): User | null {
    return sub === marta.userId ? marta : null;
  }
}

describe('DevicesController', () => {
  let app: INestApplication<App>;
  let token: string;
  const service = { register: jest.fn(), remove: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        AuthenticationModule.forRoot({
          globalGuard: false,
          accessToken: { key: 'test-secret-of-at-least-32-characters' },
          refreshToken: false,
        }),
      ],
      controllers: [DevicesController],
      providers: [TestJwtAuth, { provide: DevicesService, useValue: service }],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    // The same pipe as setup-app.ts
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
    token = (await app.get(TokenService).issue(marta.userId)).accessToken;
  });

  beforeEach(() => {
    jest.resetAllMocks();
  });

  afterAll(async () => {
    await app?.close();
  });

  const http = () => request(app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${token}` });

  it.each(['put', 'delete'] as const)(
    'answers 401 to %s without a token',
    async (method) => {
      await http()[method](PATH).expect(401);
      expect(service.register).not.toHaveBeenCalled();
      expect(service.remove).not.toHaveBeenCalled();
    },
  );

  it('registers a device of the caller', async () => {
    await http()
      .put(PATH)
      .set(auth())
      .send({ platform: 'ANDROID' })
      .expect(204);
    expect(service.register).toHaveBeenCalledWith(
      marta.userId,
      TOKEN,
      'ANDROID',
    );
  });

  it.each([
    ['an unknown platform', PATH, { platform: 'SYMBIAN' }],
    ['a body without platform', PATH, {}],
    [
      'a token too long',
      `/me/devices/${'a'.repeat(1025)}`,
      { platform: 'IOS' },
    ],
  ])('answers 400 to %s', async (_, path, body) => {
    await http().put(path).set(auth()).send(body).expect(400);
    expect(service.register).not.toHaveBeenCalled();
  });

  it('removes a device of the caller', async () => {
    await http().delete(PATH).set(auth()).expect(204);
    expect(service.remove).toHaveBeenCalledWith(marta.userId, TOKEN);
  });
});
