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
import { TripRecord } from '../src/database/entities/user/trip-record.entity';
import { User } from '../src/database/entities/user/user.entity';
import { AuthModule } from '../src/modules/auth/auth.module';
import type { AuthResponseDto } from '../src/modules/auth/dto/auth-response.dto';
import { PreferencesModule } from '../src/modules/preferences/preferences.module';
import type { RecommendationsResponseDto } from '../src/modules/recommendations/dto/recommendations-response.dto';
import { RecommendationsModule } from '../src/modules/recommendations/recommendations.module';

const HISTORY = '/me/trip-history';
const RECOMMENDATIONS = '/users/me/recommendations';
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// Runs against the real database. Only its own users are deleted.
describe('Recommendations (e2e)', () => {
  const id = randomUUID();
  const email = (label: string) => `recommend-${id}-${label}@example.com`;
  const trip = () => ({
    kind: 'SEARCHED',
    origin: { name: 'Casa', lat: 41.387, lon: 2.17 },
    destination: { name: 'Feina', type: 'work', lat: 41.404, lon: 2.1744 },
    timeMode: 'DEPART_AT',
    time: new Date().toISOString(),
  });

  let app: INestApplication<App>;
  let db: DataSource;
  let owner: string;
  let other: string;

  const post = (body: object, token = owner) =>
    request(app.getHttpServer())
      .post(HISTORY)
      .auth(token, { type: 'bearer' })
      .send(body);
  const recommended = async (token = owner) => {
    const response = await request(app.getHttpServer())
      .get(RECOMMENDATIONS)
      .auth(token, { type: 'bearer' })
      .expect(200);
    return (response.body as RecommendationsResponseDto).recommendations;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
        DatabaseModule,
        AuthModule,
        PreferencesModule,
        RecommendationsModule,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    db = moduleRef.get(DataSource);

    const register = async (label: string): Promise<string> => {
      const response = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          nickname: `e2e_${id.slice(0, 18).replaceAll('-', '')}_${label}`,
          email: email(label),
          password: randomUUID(),
        })
        .expect(201);
      return (response.body as AuthResponseDto).accessToken;
    };
    owner = await register('a');
    other = await register('b');
  });

  afterAll(async () => {
    await db
      ?.getRepository(User)
      .delete({ email: In([email('a'), email('b')]) });
    await app?.close();
  });

  it('needs a session', async () => {
    const server = app.getHttpServer();
    await request(server).post(HISTORY).send(trip()).expect(401);
    await request(server).get(RECOMMENDATIONS).expect(401);
  });

  it('rejects an invalid trip', () =>
    post({ ...trip(), time: 'now' }).expect(400));

  it('recommends to each user the trip they repeat', async () => {
    for (let i = 0; i < 3; i++) await post(trip()).expect(204);
    expect(await recommended()).toEqual([]);

    // The API only takes trips of now: move them one, two and three weeks back
    const records = db.getRepository(TripRecord);
    const user = await db
      .getRepository(User)
      .findOneByOrFail({ email: email('a') });
    const saved = await records.findBy({ userId: user.userId });
    expect(saved).toHaveLength(3);
    for (const [index, record] of saved.entries()) {
      await records.update(record.tripRecordId, {
        plannedAt: new Date(record.plannedAt.getTime() - (index + 1) * WEEK_MS),
      });
    }

    expect(await recommended()).toEqual([
      expect.objectContaining({
        origin: trip().origin,
        destination: trip().destination,
        pattern: expect.objectContaining({ timesSeen: 3 }) as unknown,
      }),
    ]);
    expect(await recommended(other)).toEqual([]);
  });

  it('saves and recommends nothing once it is off', async () => {
    const records = db.getRepository(TripRecord);
    const { userId } = await db
      .getRepository(User)
      .findOneByOrFail({ email: email('a') });
    const before = await records.countBy({ userId });
    await request(app.getHttpServer())
      .patch('/me/preferences')
      .auth(owner, { type: 'bearer' })
      .send({ recommendationsEnabled: false })
      .expect(200);

    await post(trip()).expect(204);

    expect(await records.countBy({ userId })).toBe(before);
    expect(await recommended()).toEqual([]);
  });
});
