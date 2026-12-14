import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { setupApp } from '../src/common/setup-app';
import { validateEnv } from '../src/config/env.validation';
import { DatabaseModule } from '../src/database/database.module';
import { User } from '../src/database/entities/user/user.entity';
import { AuthModule } from '../src/modules/auth/auth.module';
import type { AuthResponseDto } from '../src/modules/auth/dto/auth-response.dto';
import { PreferencesModule } from '../src/modules/preferences/preferences.module';

const PATH = '/me/preferences';

const defaults = {
  routingPreference: 'FASTEST',
  transitModes: ['SUBWAY', 'BUS', 'RAIL', 'TRAM', 'FUNICULAR', 'FERRY'],
  wheelchair: false,
  useOwnBike: false,
  useBikeShare: false,
};
const chosen = {
  routingPreference: 'LESS_WALKING',
  transitModes: ['TRAM', 'BUS'],
  wheelchair: true,
  useOwnBike: true,
  useBikeShare: true,
};

describe('/me/preferences (e2e)', () => {
  const runId = randomUUID();
  const email = `preferences-${runId}@example.com`;

  let app: INestApplication<App>;
  let moduleRef: TestingModule;
  let account: AuthResponseDto;

  const http = () => request(app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${account.accessToken}` });
  const get = () => http().get(PATH).set(auth());
  const patch = (body: object) => http().patch(PATH).set(auth()).send(body);

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
        DatabaseModule,
        AuthModule,
        PreferencesModule,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();

    const { body } = await http()
      .post('/auth/register')
      .send({
        nickname: `e2e_pref_${runId.replaceAll('-', '').slice(0, 18)}`,
        email,
        password: randomUUID(),
      })
      .expect(201);
    account = body as AuthResponseDto;
  });

  afterAll(async () => {
    await moduleRef?.get(DataSource).getRepository(User).delete({ email });
    await app?.close();
  });

  it('starts with the fastest route and every kind of transport', async () => {
    const { body } = await get().expect(200);
    expect(body).toMatchObject(defaults);
  });

  it('creates the settings with the defaults of what is not sent', async () => {
    await patch({ language: 'es' }).expect(200);

    const { body } = await get().expect(200);
    expect(body).toMatchObject({ ...defaults, language: 'es' });
  });

  it('saves the route preferences without touching the rest', async () => {
    const { body: answer } = await patch(chosen).expect(200);
    expect(answer).toMatchObject({ ...chosen, language: 'es' });

    const { body } = await get().expect(200);
    expect(body).toEqual(answer);
  });

  it('keeps the route preferences when something else changes', async () => {
    await patch({ language: 'en' }).expect(200);

    const { body } = await get().expect(200);
    expect(body).toMatchObject({ ...chosen, language: 'en' });
  });

  it.each([
    { transitModes: [] },
    { transitModes: null },
    { transitModes: ['WALK'] },
    { routingPreference: 'CHEAPEST' },
    { wheelchair: 'yes' },
  ])('rejects %j and keeps what was saved', async (body) => {
    await patch(body).expect(400);

    const { body: saved } = await get().expect(200);
    expect(saved).toMatchObject(chosen);
  });
});
