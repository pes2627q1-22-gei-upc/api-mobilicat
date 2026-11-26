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
import { AuthModule } from '../src/modules/auth/auth.module';
import type { AuthResponseDto } from '../src/modules/auth/dto/auth-response.dto';
import type { GeocodingResponseDto } from '../src/modules/geocoding/dto/geocoding-response.dto';
import { GeocodingResultType } from '../src/modules/geocoding/enums/geocoding-result-type.enum';
import { GeocodingModule } from '../src/modules/geocoding/geocoding.module';
import {
  GEOCODING_PROVIDER,
  type GeocodingProvider,
  type GeocodingResult,
} from '../src/modules/geocoding/interfaces/geocoding-provider.interface';

// Runs against the real database (to sign in), with the geocoder replaced by
// a fake: the tests never call ICGC.
const SAGRADA_FAMILIA: GeocodingResult = {
  id: 'fake:sagrada-familia',
  type: GeocodingResultType.PLACE,
  name: 'la Sagrada Família',
  label: 'la Sagrada Família, Barcelona',
  municipality: 'Barcelona',
  postalCode: null,
  lon: 2.1743,
  lat: 41.4036,
};

describe('/geocoding (e2e)', () => {
  const runId = randomUUID();
  const email = `geocoding-${runId}@example.com`;
  const provider = {
    attribution: '© Fake geocoder',
    autocomplete: jest.fn(),
    search: jest.fn(),
    reverse: jest.fn(),
  } satisfies GeocodingProvider;

  let app: INestApplication<App>;
  let db: DataSource;
  let account: AuthResponseDto;

  const http = () => request(app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${account.accessToken}` });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
        DatabaseModule,
        AuthModule,
        GeocodingModule,
      ],
    })
      .overrideProvider(GEOCODING_PROVIDER)
      .useValue(provider)
      .compile();

    db = moduleRef.get(DataSource);
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();

    const response = await http()
      .post('/auth/register')
      .send({
        nickname: `e2e_geo_${runId.slice(0, 8)}`,
        email,
        password: randomUUID(),
      })
      .expect(201);
    account = response.body as AuthResponseDto;
  });

  beforeEach(() => {
    jest.resetAllMocks();
  });

  afterAll(async () => {
    try {
      if (db?.isInitialized) {
        await db.getRepository(User).delete({ email: In([email]) });
      }
    } finally {
      await app?.close();
    }
  });

  it('needs a signed in user', async () => {
    await http()
      .get('/geocoding/autocomplete')
      .query({ q: 'sagrada' })
      .expect(401);
    expect(provider.autocomplete).not.toHaveBeenCalled();
  });

  it('autocompletes with GeoJSON points and the attribution', async () => {
    provider.autocomplete.mockResolvedValue([
      { ...SAGRADA_FAMILIA, distance: 1250 },
    ]);

    const response = await http()
      .get('/geocoding/autocomplete')
      .query({ q: ' sagrada ', lat: 41.3851, lon: 2.1734 })
      .set(auth())
      .expect(200);

    expect(provider.autocomplete).toHaveBeenCalledWith({
      text: 'sagrada',
      focus: { lat: 41.3851, lon: 2.1734 },
      limit: 5,
      types: undefined,
    });
    expect(response.body as GeocodingResponseDto).toEqual({
      results: [
        {
          id: 'fake:sagrada-familia',
          type: 'PLACE',
          name: 'la Sagrada Família',
          label: 'la Sagrada Família, Barcelona',
          municipality: 'Barcelona',
          postalCode: null,
          geom: { type: 'Point', coordinates: [2.1743, 41.4036] },
          distance: 1250,
        },
      ],
      attribution: '© Fake geocoder',
    });
  });

  it('searches with a type filter', async () => {
    provider.search.mockResolvedValue([]);

    await http()
      .get('/geocoding/search')
      .query({ q: 'sagrada familia', types: 'PLACE,LOCALITY' })
      .set(auth())
      .expect(200, { results: [], attribution: '© Fake geocoder' });
    expect(provider.search).toHaveBeenCalledWith(
      expect.objectContaining({
        types: [GeocodingResultType.PLACE, GeocodingResultType.LOCALITY],
      }),
    );
  });

  it('reverse geocodes a point', async () => {
    provider.reverse.mockResolvedValue([{ ...SAGRADA_FAMILIA, distance: 10 }]);

    const response = await http()
      .get('/geocoding/reverse')
      .query({ lat: 41.4036, lon: 2.1744, radius: 200 })
      .set(auth())
      .expect(200);

    expect(provider.reverse).toHaveBeenCalledWith({
      point: { lat: 41.4036, lon: 2.1744 },
      radius: 200,
      limit: 1,
      types: undefined,
    });
    expect((response.body as GeocodingResponseDto).results).toHaveLength(1);
  });

  it('answers 400 to a point outside Catalonia', async () => {
    await http()
      .get('/geocoding/reverse')
      .query({ lat: 40.4168, lon: -3.7038 })
      .set(auth())
      .expect(400);
    expect(provider.reverse).not.toHaveBeenCalled();
  });
});
