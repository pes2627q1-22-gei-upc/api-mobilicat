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
import { FavouriteStationsController } from './favourite-stations.controller';
import { FavouriteStationsService } from './favourite-stations.service';

const marta = {
  userId: '6f1c2e3d-0000-4000-8000-000000000001',
  nickname: 'marta.vila',
} as User;
const STATION = 'a1b2c3d4-0000-4000-8000-000000000001';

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

describe('FavouriteStationsController', () => {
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
      controllers: [FavouriteStationsController],
      providers: [
        TestJwtAuth,
        { provide: FavouriteStationsService, useValue: service },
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
    ['get', '/me/favourite-stations'],
    ['post', '/me/favourite-stations'],
    ['patch', `/me/favourite-stations/${STATION}`],
    ['delete', `/me/favourite-stations/${STATION}`],
  ] as const)('answers 401 to %s %s without a token', async (method, path) => {
    await http()[method](path).expect(401);
    expect(service[methodOf(method)]).not.toHaveBeenCalled();
  });

  it('lists the stations of the caller', async () => {
    service.findAll.mockResolvedValue([]);

    await http().get('/me/favourite-stations').set(auth()).expect(200, []);
    expect(service.findAll).toHaveBeenCalledWith(marta.userId);
  });

  it('creates a station for the caller', async () => {
    const body = { stationId: STATION, name: 'Casa', color: 0x7a88bfff };
    service.create.mockResolvedValue({ stationId: STATION });

    await http()
      .post('/me/favourite-stations')
      .set(auth())
      .send(body)
      .expect(201);
    expect(service.create).toHaveBeenCalledWith(marta.userId, body);
  });

  it('answers 400 to an invalid body', async () => {
    await http()
      .post('/me/favourite-stations')
      .set(auth())
      .send({ stationId: STATION, name: '', color: -1 })
      .expect(400);
    expect(service.create).not.toHaveBeenCalled();
  });

  it('updates a station of the caller', async () => {
    service.update.mockResolvedValue({ stationId: STATION });

    await http()
      .patch(`/me/favourite-stations/${STATION}`)
      .set(auth())
      .send({ name: 'Feina' })
      .expect(200);
    expect(service.update).toHaveBeenCalledWith(marta.userId, STATION, {
      name: 'Feina',
    });
  });

  it('removes a station of the caller', async () => {
    await http()
      .delete(`/me/favourite-stations/${STATION}`)
      .set(auth())
      .expect(204);
    expect(service.remove).toHaveBeenCalledWith(marta.userId, STATION);
  });

  it('answers 400 to a station id that is not a UUID', async () => {
    await http().delete('/me/favourite-stations/42').set(auth()).expect(400);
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
