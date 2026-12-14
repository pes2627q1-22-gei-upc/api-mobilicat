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
import { TimePreference, TRecurrence } from '../../database/enums';
import { ScheduledTripsController } from './scheduled-trips.controller';
import { ScheduledTripsService } from './scheduled-trips.service';

const marta = {
  userId: '6f1c2e3d-0000-4000-8000-000000000001',
  nickname: 'marta.vila',
} as User;
const TRIP = 'f0000000-0000-4000-8000-000000000001';

const body = {
  name: 'Feina',
  origin: { name: 'Plaça Catalunya', lat: 41.387, lon: 2.17 },
  destination: { name: 'Campus Nord' },
  timeMode: TimePreference.ARRIVE_BY,
  time: '09:00',
  startDate: '2026-12-14',
  recurrence: TRecurrence.WEEKLY,
  weekdays: ['monday', 'wednesday'],
  alertMinutesBefore: 10,
  durationMinutes: 35,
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

describe('ScheduledTripsController', () => {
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
      controllers: [ScheduledTripsController],
      providers: [
        TestJwtAuth,
        { provide: ScheduledTripsService, useValue: service },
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
    ['get', '/me/scheduled-trips', 'findAll'],
    ['post', '/me/scheduled-trips', 'create'],
    ['patch', `/me/scheduled-trips/${TRIP}`, 'update'],
    ['delete', `/me/scheduled-trips/${TRIP}`, 'remove'],
  ] as const)(
    'answers 401 to %s %s without a token',
    async (method, path, handler) => {
      await http()[method](path).expect(401);
      expect(service[handler]).not.toHaveBeenCalled();
    },
  );

  it('lists the trips of the caller', async () => {
    service.findAll.mockResolvedValue([]);

    await http().get('/me/scheduled-trips').set(auth()).expect(200, []);
    expect(service.findAll).toHaveBeenCalledWith(marta.userId);
  });

  it('creates a trip for the caller', async () => {
    service.create.mockResolvedValue({ id: TRIP });

    await http().post('/me/scheduled-trips').set(auth()).send(body).expect(201);
    expect(service.create).toHaveBeenCalledWith(marta.userId, body);
  });

  // Fields no request may carry, neither to create nor to edit
  const invalid: [string, object][] = [
    ['a blank name', { name: '  ' }],
    ['a null syncToGoogle', { syncToGoogle: null }],
    ['a text syncToGoogle', { syncToGoogle: 'yes' }],
    ['a null name', { name: null }],
    ['a long name', { name: 'a'.repeat(51) }],
    ['an origin without a name', { origin: { lat: 41, lon: 2 } }],
    ['a null origin', { origin: null }],
    ['a point without its longitude', { origin: { name: 'A', lat: 41 } }],
    ['a latitude out of range', { origin: { name: 'A', lat: 91, lon: 2 } }],
    ['an unknown time mode', { timeMode: 'WHENEVER' }],
    ['a time without a leading zero', { time: '9:00' }],
    ['an impossible time', { time: '24:00' }],
    ['an impossible date', { startDate: '2026-02-31' }],
    ['a date with a time', { startDate: '2026-12-14T09:00:00Z' }],
    ['a null date', { startDate: null }],
    ['an unknown recurrence', { recurrence: 'DAILY' }],
    ['an unknown weekday', { weekdays: ['dilluns'] }],
    ['a repeated weekday', { weekdays: ['monday', 'monday'] }],
    ['an alert of 0 minutes', { alertMinutesBefore: 0 }],
    ['a duration over a day', { durationMinutes: 1441 }],
    ['a saved route that is not a UUID', { favouriteRouteId: 'fr_9' }],
  ];

  it.each(invalid)('answers 400 to %s', async (_label, fields) => {
    await http()
      .post('/me/scheduled-trips')
      .set(auth())
      .send({ ...body, ...fields })
      .expect(400);
    await http()
      .patch(`/me/scheduled-trips/${TRIP}`)
      .set(auth())
      .send(fields)
      .expect(400);
    expect(service.create).not.toHaveBeenCalled();
    expect(service.update).not.toHaveBeenCalled();
  });

  it('answers 400 if a required field is missing', async () => {
    const { startDate: _, ...rest } = body;
    await http().post('/me/scheduled-trips').set(auth()).send(rest).expect(400);
  });

  it('lets null clear the optional fields', async () => {
    const cleared = {
      favouriteRouteId: null,
      alertMinutesBefore: null,
      durationMinutes: null,
    };
    await http()
      .patch(`/me/scheduled-trips/${TRIP}`)
      .set(auth())
      .send(cleared)
      .expect(200);
    expect(service.update).toHaveBeenCalledWith(marta.userId, TRIP, cleared);
  });

  it('updates a trip of the caller', async () => {
    service.update.mockResolvedValue({ id: TRIP });

    await http()
      .patch(`/me/scheduled-trips/${TRIP}`)
      .set(auth())
      .send({ time: '08:00' })
      .expect(200);
    expect(service.update).toHaveBeenCalledWith(marta.userId, TRIP, {
      time: '08:00',
    });
  });

  it('removes a trip of the caller', async () => {
    await http().delete(`/me/scheduled-trips/${TRIP}`).set(auth()).expect(204);
    expect(service.remove).toHaveBeenCalledWith(marta.userId, TRIP);
  });

  it('answers 400 to an id that is not a UUID', async () => {
    await http().patch('/me/scheduled-trips/42').set(auth()).expect(400);
    await http().delete('/me/scheduled-trips/42').set(auth()).expect(400);
    expect(service.update).not.toHaveBeenCalled();
    expect(service.remove).not.toHaveBeenCalled();
  });
});
