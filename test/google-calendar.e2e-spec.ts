import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { setupApp } from '../src/common/setup-app';
import { validateEnv } from '../src/config/env.validation';
import { DatabaseModule } from '../src/database/database.module';
import { GoogleCalendarLink } from '../src/database/entities/user/google-calendar-link.entity';
import { User } from '../src/database/entities/user/user.entity';
import { AuthModule } from '../src/modules/auth/auth.module';
import type { AuthResponseDto } from '../src/modules/auth/dto/auth-response.dto';
import {
  CALENDAR_SCOPE,
  GOOGLE_EVENTS_URL,
  GOOGLE_REVOKE_URL,
  GOOGLE_TOKEN_URL,
} from '../src/modules/google-calendar/google-calendar.client';
import { GoogleCalendarModule } from '../src/modules/google-calendar/google-calendar.module';
import type { ScheduledTripResponseDto } from '../src/modules/scheduled-trips/dto/scheduled-trip-response.dto';
import { ScheduledTripsModule } from '../src/modules/scheduled-trips/scheduled-trips.module';
import type { UserDataExportDto } from '../src/modules/users/dto/user-data-export.dto';
import { UsersModule } from '../src/modules/users/users.module';

// A plain object, not an instance of the class
type TripBody = Pick<ScheduledTripResponseDto, keyof ScheduledTripResponseDto>;

const PATH = '/me/google-calendar';
const TRIPS = '/me/scheduled-trips';

const body = {
  name: 'Metge',
  origin: { name: 'Casa' },
  destination: { name: 'CAP' },
  timeMode: 'DEPART_AT',
  time: '10:00',
  startDate: '2026-12-14',
  recurrence: 'ONCE',
  syncToGoogle: true,
};

// Needs the PostGIS database configured by DATABASE_* or .env. Google is a
// fake that keeps the events in memory
describe('/me/google-calendar (e2e)', () => {
  const id = randomUUID();
  const email = `google-calendar-${id}@example.com`;
  const events = new Map<string, { summary: string }>();
  let revoked: boolean;
  let googleDown: boolean;

  let app: INestApplication<App>;
  let db: DataSource;
  let account: AuthResponseDto;

  const http = () => request(app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${account.accessToken}` });
  const connect = () =>
    http()
      .put(PATH)
      .set(auth())
      .send({ code: 'code', platform: 'ANDROID' })
      .expect(200);
  const create = async (): Promise<TripBody> => {
    const response = await http()
      .post(TRIPS)
      .set(auth())
      .send(body)
      .expect(201);
    return response.body as TripBody;
  };

  const fakeGoogle = (url: string, init: RequestInit): Response => {
    if (googleDown) return new Response(null, { status: 503 });
    if (url === GOOGLE_REVOKE_URL) {
      revoked = true;
      return Response.json({});
    }
    if (url === GOOGLE_TOKEN_URL) {
      const refreshing =
        (init.body as URLSearchParams).get('grant_type') === 'refresh_token';
      if (refreshing && revoked) {
        return Response.json({ error: 'invalid_grant' }, { status: 400 });
      }
      revoked = false;
      return Response.json({
        access_token: 'access',
        refresh_token: 'refresh',
        scope: `openid ${CALENDAR_SCOPE}`,
      });
    }
    const eventId = url.slice(GOOGLE_EVENTS_URL.length + 1);
    if (init.method === 'POST') {
      const event = JSON.parse(init.body as string) as {
        id: string;
        summary: string;
      };
      events.set(event.id, event);
      return Response.json(event);
    }
    if (!events.has(eventId)) return new Response(null, { status: 404 });
    if (init.method === 'DELETE') {
      events.delete(eventId);
      return new Response(null, { status: 204 });
    }
    events.set(eventId, JSON.parse(init.body as string) as { summary: string });
    return Response.json({});
  };

  beforeAll(async () => {
    // Over the ones in .env
    process.env.GOOGLE_CLIENT_IDS = 'web-id';
    process.env.GOOGLE_CLIENT_SECRET = 'secret';
    process.env.GOOGLE_TOKENS_KEY = 'ab'.repeat(32);
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
        DatabaseModule,
        AuthModule,
        UsersModule,
        ScheduledTripsModule,
        GoogleCalendarModule,
      ],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    setupApp(app);
    await app.init();
    db = moduleRef.get<DataSource>(DataSource);

    const response = await http()
      .post('/auth/register')
      .send({
        nickname: `e2e_${id.slice(0, 18).replaceAll('-', '')}`,
        email,
        password: randomUUID(),
      })
      .expect(201);
    account = response.body as AuthResponseDto;
  });

  beforeEach(() => {
    events.clear();
    revoked = false;
    googleDown = false;
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation((url, init) =>
        Promise.resolve(fakeGoogle(url as string, init as RequestInit)),
      );
  });

  afterEach(async () => {
    const { body: trips } = await http().get(TRIPS).set(auth());
    for (const trip of trips as TripBody[]) {
      await http().delete(`${TRIPS}/${trip.id}`).set(auth()).expect(204);
    }
    await http().delete(PATH).set(auth()).expect(204);
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await db?.getRepository(User).delete({ email });
    await app?.close();
  });

  it('copies the trips made before connecting and follows them', async () => {
    const waiting = await create();
    expect(waiting).toMatchObject({ syncToGoogle: true, googleEventId: null });

    await connect();
    const eventId = waiting.id.replaceAll('-', '');
    expect([...events.keys()]).toEqual([eventId]);
    await http()
      .get(TRIPS)
      .set(auth())
      .expect(200, [{ ...waiting, googleEventId: eventId }]);

    const trip = `${TRIPS}/${waiting.id}`;
    await http().patch(trip).set(auth()).send({ name: 'CAP' }).expect(200);
    expect(events.get(eventId)?.summary).toBe('CAP');

    await http()
      .patch(trip)
      .set(auth())
      .send({ syncToGoogle: false })
      .expect(200);
    expect(events.size).toBe(0);

    await http()
      .patch(trip)
      .set(auth())
      .send({ syncToGoogle: true })
      .expect(200);
    expect(events.size).toBe(1);
    await http().delete(trip).set(auth()).expect(204);
    expect(events.size).toBe(0);
  });

  it('leaves the events in Google when disconnecting', async () => {
    await connect();
    const trip = await create();

    await http().delete(PATH).set(auth()).expect(204);

    expect(revoked).toBe(true);
    expect(events.size).toBe(1);
    await http()
      .get(TRIPS)
      .set(auth())
      .expect(200, [{ ...trip, syncToGoogle: false, googleEventId: null }]);
    await http()
      .get(PATH)
      .set(auth())
      .expect(200, { available: true, connected: false, account: null });
  });

  it('saves the trip while Google is down', async () => {
    await connect();
    googleDown = true;

    const trip = await create();

    expect(trip.googleEventId).toBeNull();
  });

  it('is disconnected once the user takes the access away', async () => {
    await connect();
    revoked = true;

    await create();

    const { body: status } = await http().get(PATH).set(auth()).expect(200);
    expect(status).toMatchObject({ connected: false });
    // Connecting again copies it
    await connect();
    expect(events.size).toBe(1);
  });

  it('checks the code and the platform', async () => {
    await http().put(PATH).send({}).expect(401);
    await http().put(PATH).set(auth()).send({ code: 'code' }).expect(400);
    await http()
      .put(PATH)
      .set(auth())
      .send({ code: '', platform: 'WEB' })
      .expect(400);
  });

  it('comes in the data export without the token', async () => {
    await connect();

    const { body: data } = await http()
      .get('/me/export-data')
      .set(auth())
      .expect(200);

    const { googleCalendar } = data as UserDataExportDto;
    expect(Object.keys(googleCalendar ?? {}).sort()).toEqual([
      'account',
      'connectedAt',
    ]);
  });

  // Last one: it deletes the account
  it('goes away with the account', async () => {
    await connect();
    const { userId } = account.user;

    await http().delete('/me').set(auth()).expect(204);

    expect(revoked).toBe(true);
    await expect(
      db.getRepository(GoogleCalendarLink).existsBy({ userId }),
    ).resolves.toBe(false);
  });
});
