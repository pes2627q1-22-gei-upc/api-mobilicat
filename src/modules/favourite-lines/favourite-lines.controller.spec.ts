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
import { FavouriteLinesController } from './favourite-lines.controller';
import { FavouriteLinesService } from './favourite-lines.service';

const marta = {
  userId: '6f1c2e3d-0000-4000-8000-000000000001',
  nickname: 'marta.vila',
} as User;
const LINE = 'a1b2c3d4-0000-4000-8000-000000000001';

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

describe('FavouriteLinesController', () => {
  let app: INestApplication<App>;
  let token: string;
  const service = {
    findAll: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        AuthenticationModule.forRoot({
          globalGuard: false,
          accessToken: { key: 'test-secret-of-at-least-32-characters' },
          refreshToken: false,
        }),
      ],
      controllers: [FavouriteLinesController],
      providers: [
        TestJwtAuth,
        { provide: FavouriteLinesService, useValue: service },
      ],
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

  it.each([
    ['get', '/me/favourite-lines'],
    ['post', '/me/favourite-lines'],
    ['patch', `/me/favourite-lines/${LINE}`],
    ['delete', `/me/favourite-lines/${LINE}`],
  ] as const)('answers 401 to %s %s without a token', async (method, path) => {
    await http()[method](path).expect(401);
    expect(service[methodOf(method)]).not.toHaveBeenCalled();
  });

  it('lists the lines of the caller', async () => {
    service.findAll.mockResolvedValue([]);

    await http().get('/me/favourite-lines').set(auth()).expect(200, []);
    expect(service.findAll).toHaveBeenCalledWith(marta.userId);
  });

  it('creates a line for the caller', async () => {
    const body = { routeId: LINE, name: 'Al cole', color: 0x7a88bfff };
    service.create.mockResolvedValue({ routeId: LINE });

    await http().post('/me/favourite-lines').set(auth()).send(body).expect(201);
    expect(service.create).toHaveBeenCalledWith(marta.userId, body);
  });

  it('answers 400 to an invalid body', async () => {
    await http()
      .post('/me/favourite-lines')
      .set(auth())
      .send({ routeId: LINE, name: '', color: -1 })
      .expect(400);
    expect(service.create).not.toHaveBeenCalled();
  });

  it('creates a line with only its id', async () => {
    service.create.mockResolvedValue({ routeId: LINE });

    await http()
      .post('/me/favourite-lines')
      .set(auth())
      .send({ routeId: LINE })
      .expect(201);
    expect(service.create).toHaveBeenCalledWith(marta.userId, {
      routeId: LINE,
    });
  });

  it.each([
    ['post', '/me/favourite-lines', { routeId: LINE, name: null }],
    ['patch', `/me/favourite-lines/${LINE}`, { color: null }],
  ] as const)(
    'answers 400 to %s %s with a null field',
    async (method, path, body) => {
      await http()[method](path).set(auth()).send(body).expect(400);
      expect(service[methodOf(method)]).not.toHaveBeenCalled();
    },
  );

  it('updates a line of the caller', async () => {
    service.update.mockResolvedValue({ routeId: LINE });

    await http()
      .patch(`/me/favourite-lines/${LINE}`)
      .set(auth())
      .send({ name: 'Feina' })
      .expect(200);
    expect(service.update).toHaveBeenCalledWith(marta.userId, LINE, {
      name: 'Feina',
    });
  });

  it.each([
    ['patch', { name: 'Feina' }],
    ['delete', undefined],
  ] as const)('lowercases the line id of %s', async (method, body) => {
    await http()
      [method](`/me/favourite-lines/${LINE.toUpperCase()}`)
      .set(auth())
      .send(body)
      .expect(method === 'delete' ? 204 : 200);
    expect(service[methodOf(method)]).toHaveBeenCalledWith(
      marta.userId,
      LINE,
      ...(body ? [body] : []),
    );
  });

  it('removes a line of the caller', async () => {
    await http().delete(`/me/favourite-lines/${LINE}`).set(auth()).expect(204);
    expect(service.remove).toHaveBeenCalledWith(marta.userId, LINE);
  });

  it('answers 400 to a line id that is not a UUID', async () => {
    await http().delete('/me/favourite-lines/42').set(auth()).expect(400);
    expect(service.remove).not.toHaveBeenCalled();
  });
});

function methodOf(
  method: 'get' | 'post' | 'patch' | 'delete',
): 'findAll' | 'create' | 'update' | 'remove' {
  return (
    {
      get: 'findAll',
      post: 'create',
      patch: 'update',
      delete: 'remove',
    } as const
  )[method];
}
