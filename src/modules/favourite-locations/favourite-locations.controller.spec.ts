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
import { FavouriteLocationsController } from './favourite-locations.controller';
import { FavouriteLocationsService } from './favourite-locations.service';

const marta = {
  userId: '6f1c2e3d-0000-4000-8000-000000000001',
  nickname: 'marta.vila',
} as User;
const FAVOURITE = 'f0000000-0000-4000-8000-000000000001';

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

describe('FavouriteLocationsController', () => {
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
      controllers: [FavouriteLocationsController],
      providers: [
        TestJwtAuth,
        { provide: FavouriteLocationsService, useValue: service },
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
    ['get', '/me/favourite-locations'],
    ['post', '/me/favourite-locations'],
    ['patch', `/me/favourite-locations/${FAVOURITE}`],
    ['delete', `/me/favourite-locations/${FAVOURITE}`],
  ] as const)('answers 401 to %s %s without a token', async (method, path) => {
    await http()[method](path).expect(401);
    expect(service[methodOf(method)]).not.toHaveBeenCalled();
  });

  it('lists the favourite locations of the caller', async () => {
    service.findAll.mockResolvedValue([]);

    await http().get('/me/favourite-locations').set(auth()).expect(200, []);
    expect(service.findAll).toHaveBeenCalledWith(marta.userId);
  });

  it('creates a favourite location for the caller', async () => {
    const body = { name: 'Casa', color: 0x7a88bfff, lat: 41.3851, lon: 2.1734 };
    service.create.mockResolvedValue({ favouriteLocationId: FAVOURITE });

    await http()
      .post('/me/favourite-locations')
      .set(auth())
      .send(body)
      .expect(201);
    expect(service.create).toHaveBeenCalledWith(marta.userId, body);
  });

  it('answers 400 to an invalid body', async () => {
    await http()
      .post('/me/favourite-locations')
      .set(auth())
      .send({ name: '', color: -1, lat: 41.3851 })
      .expect(400);
    expect(service.create).not.toHaveBeenCalled();
  });

  it('updates a favourite location of the caller', async () => {
    service.update.mockResolvedValue({ favouriteLocationId: FAVOURITE });

    await http()
      .patch(`/me/favourite-locations/${FAVOURITE}`)
      .set(auth())
      .send({ name: 'Feina' })
      .expect(200);
    expect(service.update).toHaveBeenCalledWith(marta.userId, FAVOURITE, {
      name: 'Feina',
    });
  });

  it('removes a favourite location of the caller', async () => {
    await http()
      .delete(`/me/favourite-locations/${FAVOURITE}`)
      .set(auth())
      .expect(204);
    expect(service.remove).toHaveBeenCalledWith(marta.userId, FAVOURITE);
  });

  it('answers 400 to an id that is not a UUID', async () => {
    await http().delete('/me/favourite-locations/42').set(auth()).expect(400);
    expect(service.remove).not.toHaveBeenCalled();
  });

  it('passes the id in lowercase', async () => {
    await http()
      .delete(`/me/favourite-locations/${FAVOURITE.toUpperCase()}`)
      .set(auth())
      .expect(204);
    expect(service.remove).toHaveBeenCalledWith(marta.userId, FAVOURITE);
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
