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
import { TimePreference } from '../../database/enums';
import { FavouriteRoutesController } from './favourite-routes.controller';
import { FavouriteRoutesService } from './favourite-routes.service';

const marta = {
  userId: '6f1c2e3d-0000-4000-8000-000000000001',
  nickname: 'marta.vila',
} as User;
const FAVOURITE = 'f0000000-0000-4000-8000-000000000001';

const body = {
  name: 'Casa → Feina',
  itinerary: {
    legs: [
      {
        mode: 'WALK',
        startTime: 1795590000000,
        endTime: 1795590300000,
        from: { lat: 41.3851, lon: 2.1734 },
        to: { lat: 41.3866, lon: 2.1689 },
      },
    ],
  },
  weekdays: ['monday', 'friday'],
  targetTime: '08:30',
  timePreference: TimePreference.ARRIVE_BY,
};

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

describe('FavouriteRoutesController', () => {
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
      controllers: [FavouriteRoutesController],
      providers: [
        TestJwtAuth,
        { provide: FavouriteRoutesService, useValue: service },
      ],
    }).compile();

    app = moduleRef.createNestApplication({ logger: false });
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
    ['get', '/me/favourite-routes', 'findAll'],
    ['post', '/me/favourite-routes', 'create'],
    ['patch', `/me/favourite-routes/${FAVOURITE}`, 'update'],
    ['delete', `/me/favourite-routes/${FAVOURITE}`, 'remove'],
  ] as const)(
    'answers 401 to %s %s without a token',
    async (method, path, handler) => {
      await http()[method](path).expect(401);
      expect(service[handler]).not.toHaveBeenCalled();
    },
  );

  it('lists the routes of the caller', async () => {
    service.findAll.mockResolvedValue([]);

    await http().get('/me/favourite-routes').set(auth()).expect(200, []);
    expect(service.findAll).toHaveBeenCalledWith(marta.userId);
  });

  it('creates a route for the caller', async () => {
    service.create.mockResolvedValue({ favouriteRouteId: FAVOURITE });

    await http()
      .post('/me/favourite-routes')
      .set(auth())
      .send(body)
      .expect(201);
    expect(service.create).toHaveBeenCalledWith(marta.userId, body);
  });

  it('answers 400 to an invalid body', async () => {
    await http()
      .post('/me/favourite-routes')
      .set(auth())
      .send({ ...body, weekdays: [], targetTime: '8:30' })
      .expect(400);
    expect(service.create).not.toHaveBeenCalled();
  });

  it('updates a route of the caller', async () => {
    service.update.mockResolvedValue({ favouriteRouteId: FAVOURITE });

    await http()
      .patch(`/me/favourite-routes/${FAVOURITE}`)
      .set(auth())
      .send({ targetTime: '09:00' })
      .expect(200);
    expect(service.update).toHaveBeenCalledWith(marta.userId, FAVOURITE, {
      targetTime: '09:00',
    });
  });

  it('removes a route of the caller', async () => {
    await http()
      .delete(`/me/favourite-routes/${FAVOURITE}`)
      .set(auth())
      .expect(204);
    expect(service.remove).toHaveBeenCalledWith(marta.userId, FAVOURITE);
  });

  it('answers 400 to an id that is not a UUID', async () => {
    await http().patch('/me/favourite-routes/42').set(auth()).expect(400);
    await http().delete('/me/favourite-routes/42').set(auth()).expect(400);
    expect(service.update).not.toHaveBeenCalled();
    expect(service.remove).not.toHaveBeenCalled();
  });
});
