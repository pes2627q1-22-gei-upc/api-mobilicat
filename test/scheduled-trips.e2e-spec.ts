import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource, In } from 'typeorm';
import { setupApp } from '../src/common/setup-app';
import { validateEnv } from '../src/config/env.validation';
import { DatabaseModule } from '../src/database/database.module';
import { PersonalizedRoute } from '../src/database/entities/route/personalized-route.entity';
import { FavouriteRoute } from '../src/database/entities/user/favourite-route.entity';
import { User } from '../src/database/entities/user/user.entity';
import { TimePreference } from '../src/database/enums';
import { AuthModule } from '../src/modules/auth/auth.module';
import type { AuthResponseDto } from '../src/modules/auth/dto/auth-response.dto';
import type { ScheduledTripResponseDto } from '../src/modules/scheduled-trips/dto/scheduled-trip-response.dto';
import { ScheduledTripsModule } from '../src/modules/scheduled-trips/scheduled-trips.module';
import type { UserDataExportDto } from '../src/modules/users/dto/user-data-export.dto';
import { UsersModule } from '../src/modules/users/users.module';

// A plain object, not an instance of the class
type TripBody = Pick<ScheduledTripResponseDto, keyof ScheduledTripResponseDto>;

const PATH = '/me/scheduled-trips';

// Same JSON as the app sends (ScheduledTrip.toJson)
const weekly = {
  name: 'Feina',
  origin: { name: 'Plaça Catalunya', lat: 41.387, lon: 2.17 },
  destination: { name: 'Campus Nord' },
  timeMode: 'ARRIVE_BY',
  time: '09:00',
  startDate: '2026-12-14',
  recurrence: 'WEEKLY',
  weekdays: ['monday', 'wednesday'],
  alertMinutesBefore: 10,
  durationMinutes: 35,
  syncToGoogle: false,
};
const once = {
  name: 'Metge',
  origin: { name: 'Casa' },
  destination: { name: 'CAP' },
  timeMode: 'DEPART_AT',
  time: '00:05',
  startDate: '2026-12-10',
  recurrence: 'ONCE',
};

// Needs the PostGIS database configured by DATABASE_* or .env
describe('/me/scheduled-trips (e2e)', () => {
  const id = randomUUID();
  const email = (label: string) => `scheduled-trips-${id}-${label}@example.com`;
  const emails = [email('a'), email('b')];
  const personalizedRouteId = randomUUID();

  let app: INestApplication<App>;
  let db: DataSource;
  let owner: AuthResponseDto;
  let other: AuthResponseDto;

  const http = () => request(app.getHttpServer());
  const auth = (account = owner) => ({
    Authorization: `Bearer ${account.accessToken}`,
  });
  const create = async (body: object, account = owner): Promise<TripBody> => {
    const response = await http()
      .post(PATH)
      .set(auth(account))
      .send(body)
      .expect(201);
    return response.body as TripBody;
  };
  const list = (account = owner) => http().get(PATH).set(auth(account));
  const patch = (tripId: string, body: object, account = owner) =>
    http().patch(`${PATH}/${tripId}`).set(auth(account)).send(body);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
        DatabaseModule,
        AuthModule,
        UsersModule,
        ScheduledTripsModule,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    db = moduleRef.get<DataSource>(DataSource);

    const register = async (label: string): Promise<AuthResponseDto> => {
      const response = await http()
        .post('/auth/register')
        .send({
          nickname: `e2e_${id.slice(0, 18).replaceAll('-', '')}_${label}`,
          email: email(label),
          password: randomUUID(),
        })
        .expect(201);
      return response.body as AuthResponseDto;
    };
    owner = await register('a');
    other = await register('b');
  });

  afterEach(async () => {
    for (const account of [owner, other]) {
      const { body } = await list(account);
      for (const trip of body as TripBody[]) {
        await http()
          .delete(`${PATH}/${trip.id}`)
          .set(auth(account))
          .expect(204);
      }
    }
  });

  afterAll(async () => {
    await db?.getRepository(PersonalizedRoute).delete({ personalizedRouteId });
    await db?.getRepository(User).delete({ email: In(emails) });
    await app?.close();
  });

  it('creates trips and lists them by date', async () => {
    const second = await create(weekly);
    const first = await create(once);

    const { syncToGoogle: _, ...sent } = weekly;
    expect(second).toEqual({
      ...sent,
      id: second.id,
      destination: { name: 'Campus Nord', lat: null, lon: null },
      favouriteRouteId: null,
    });
    expect(first).toMatchObject({
      time: '00:05',
      startDate: '2026-12-10',
      weekdays: [],
      alertMinutesBefore: null,
      durationMinutes: null,
    });
    await list().expect(200, [first, second]);
  });

  it('edits and deletes a trip', async () => {
    const trip = await create(weekly);

    const edited = { ...trip, time: '08:15', alertMinutesBefore: null };
    await patch(trip.id, { time: '08:15', alertMinutesBefore: null }).expect(
      200,
      edited,
    );
    await patch(trip.id, {}).expect(200, edited);
    await patch(trip.id, { weekdays: [] }).expect(400);
    await patch(trip.id, { recurrence: 'ONCE' }).expect(200, {
      ...edited,
      recurrence: 'ONCE',
      weekdays: [],
    });
    await patch(trip.id, { recurrence: 'WEEKLY' }).expect(400);

    await http().delete(`${PATH}/${trip.id}`).set(auth()).expect(204);
    await http().delete(`${PATH}/${trip.id}`).set(auth()).expect(404);
    await patch(trip.id, { time: '10:00' }).expect(404);
    await list().expect(200, []);
  });

  it('keeps the trips of each user apart', async () => {
    const trip = await create(weekly);

    await list(other).expect(200, []);
    await patch(trip.id, { name: 'Meu' }, other).expect(404);
    await http().delete(`${PATH}/${trip.id}`).set(auth(other)).expect(404);
    await list().expect(200, [trip]);
  });

  it('outlives the saved route it comes from', async () => {
    await db.getRepository(PersonalizedRoute).insert({
      personalizedRouteId,
      startTime: '08:25',
      endTime: '09:00',
      medianOffset: 0,
    });
    const { favouriteRouteId } = await db.getRepository(FavouriteRoute).save({
      userId: owner.user.userId,
      personalizedRouteId,
      name: 'Feina',
      monday: true,
      targetTime: '09:00',
      timePreference: TimePreference.ARRIVE_BY,
    });

    const trip = await create({ ...weekly, favouriteRouteId });
    expect(trip.favouriteRouteId).toBe(favouriteRouteId);
    // Another user cannot link it
    await http()
      .post(PATH)
      .set(auth(other))
      .send({ ...weekly, favouriteRouteId })
      .expect(404);

    await db.getRepository(PersonalizedRoute).delete({ personalizedRouteId });
    await list().expect(200, [{ ...trip, favouriteRouteId: null }]);
  });

  it('comes in the data export', async () => {
    const trip = await create(weekly);

    const { body } = await http()
      .get('/me/export-data')
      .set(auth())
      .expect(200);
    expect((body as UserDataExportDto).scheduledTrips).toEqual([trip]);
  });
});
