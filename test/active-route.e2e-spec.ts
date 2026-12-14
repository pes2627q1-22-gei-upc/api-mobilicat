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
import { User } from '../src/database/entities/user/user.entity';
import { ActiveRouteModule } from '../src/modules/active-route/active-route.module';
import type { ActiveRouteResponseDto } from '../src/modules/active-route/dto/active-route-response.dto';
import { AuthModule } from '../src/modules/auth/auth.module';
import type { AuthResponseDto } from '../src/modules/auth/dto/auth-response.dto';

const PATH = '/me/active-route';

// Runs against the real database. Only its own users are deleted.
describe('/me/active-route (e2e)', () => {
  const id = randomUUID();
  const email = (label: string) => `active-route-${id}-${label}@example.com`;
  const minutes = (count: number) =>
    new Date(Date.now() + count * 60_000).toISOString();
  const body = (destinationName = 'Sagrada Família') => ({
    destinationName,
    endsAt: minutes(30),
    stretches: [
      {
        sequence: 1,
        lineName: 'L3',
        routeId: randomUUID(),
        fromStopId: randomUUID(),
        toStopId: randomUUID(),
        intermediateStopIds: [randomUUID()],
        scheduledStartTime: minutes(5),
        endTime: minutes(20),
      },
    ],
  });

  let app: INestApplication<App>;
  let db: DataSource;
  let owner: string;
  let other: string;

  const call = (method: 'get' | 'put' | 'delete', token = owner) =>
    request(app.getHttpServer())[method](PATH).auth(token, { type: 'bearer' });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
        DatabaseModule,
        AuthModule,
        ActiveRouteModule,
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

  it('needs a session', () =>
    request(app.getHttpServer()).get(PATH).expect(401));

  it('starts, replaces and finishes the route of each user', async () => {
    await call('get').expect(404);

    const first = await call('put').send(body()).expect(200);
    const started = first.body as ActiveRouteResponseDto;
    expect(started).toMatchObject({
      destinationName: 'Sagrada Família',
      affectations: [],
    });
    expect((await call('get').expect(200)).body).toEqual(started);
    await call('get', other).expect(404);

    await call('put').send(body('Sants')).expect(200);
    const { body: replaced } = (await call('get').expect(200)) as {
      body: ActiveRouteResponseDto;
    };
    expect(replaced.destinationName).toBe('Sants');
    expect(replaced.activeRouteId).not.toBe(started.activeRouteId);

    await call('delete').expect(204);
    await call('delete').expect(204);
    await call('get').expect(404);
  });

  it.each([
    ['no stretches', { stretches: [] }],
    ['an arrival in the past', { endsAt: minutes(-1) }],
    ['an arrival too far away', { endsAt: minutes(25 * 60) }],
    ['a time without zone', { endsAt: '2026-12-14T10:00:00' }],
    ['an empty destination', { destinationName: ' ' }],
  ])('refuses %s', (_, change) =>
    call('put')
      .send({ ...body(), ...change })
      .expect(400),
  );
});
