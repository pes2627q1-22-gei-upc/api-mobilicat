import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource, In } from 'typeorm';
import { setupApp } from '../src/common/setup-app';
import { validateEnv } from '../src/config/env.validation';
import { DatabaseModule } from '../src/database/database.module';
import { Agency } from '../src/database/entities/gtfs/agency.entity';
import { Route } from '../src/database/entities/gtfs/route.entity';
import { FavouriteLine } from '../src/database/entities/user/favourite-line.entity';
import { User } from '../src/database/entities/user/user.entity';
import { TRoute } from '../src/database/enums/t-route.enum';
import { AuthModule } from '../src/modules/auth/auth.module';
import type { AuthResponseDto } from '../src/modules/auth/dto/auth-response.dto';
import { FavouriteLinesModule } from '../src/modules/favourite-lines/favourite-lines.module';

const PATH = '/me/favourite-lines';
const MAX_COLOR = 0xffffffff;

// Set FAVOURITE_LINES_E2E_URL to test a running API against the same PostGIS
// database configured by DATABASE_* or .env. Otherwise start the Nest modules
// in-process. Only the uniquely identified fixtures below are cleaned up.
const baseUrl = process.env.FAVOURITE_LINES_E2E_URL;

describe('/me/favourite-lines (e2e)', () => {
  const agencyId = randomUUID();
  const email = (label: string) =>
    `favourite-lines-${agencyId}-${label}@example.com`;
  const emails = [email('a'), email('b')];
  const shortLine = {
    routeId: `a${randomUUID().slice(1)}`,
    agencyId,
    sourceId: 'L1',
    routeShortName: 'L1',
    routeLongName: 'Long name for L1',
    routeType: TRoute.SUBWAY,
    routeColor: MAX_COLOR,
    routeTextColor: 0xff,
    routeDesc: null,
  };
  const longLine = {
    ...shortLine,
    routeId: randomUUID(),
    sourceId: 'L2',
    routeShortName: null,
    routeLongName: 'A long name for a line with no short name, stored in full',
    routeColor: 0x123456ff,
  };

  let app: INestApplication<App> | undefined;
  let moduleRef: TestingModule | undefined;
  let db: DataSource | undefined;
  let owner: AuthResponseDto;
  let other: AuthResponseDto;

  const http = () => request(baseUrl ?? app!.getHttpServer());
  const auth = (account = owner) => ({
    Authorization: `Bearer ${account.accessToken}`,
  });
  const linePath = (routeId: string = shortLine.routeId) =>
    `${PATH}/${routeId}`;
  const save = (body: Record<string, unknown>, account = owner) =>
    http().post(PATH).set(auth(account)).send(body);
  const list = (account = owner) => http().get(PATH).set(auth(account));
  const patch = (
    body: Record<string, unknown>,
    routeId: string = shortLine.routeId,
  ) => http().patch(linePath(routeId)).set(auth()).send(body);

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
        DatabaseModule,
        ...(baseUrl ? [] : [AuthModule, FavouriteLinesModule]),
      ],
    }).compile();
    db = moduleRef.get<DataSource>(DataSource);
    if (!baseUrl) {
      app = moduleRef.createNestApplication();
      setupApp(app);
      await app.init();
    }

    await db.getRepository(Agency).insert({
      agencyId,
      agencyName: 'Favourite Lines E2E',
      agencyUrl: 'https://example.com',
      agencyTimezone: 'Europe/Madrid',
    });
    // TypeORM merges returned database values into the objects passed to insert.
    await db.getRepository(Route).insert([{ ...shortLine }, { ...longLine }]);

    const register = async (label: string): Promise<AuthResponseDto> => {
      const response = await http()
        .post('/auth/register')
        .send({
          nickname: `e2e_${agencyId.slice(0, 18).replaceAll('-', '')}_${label}`,
          email: email(label),
          password: randomUUID(),
        })
        .expect(201);
      return response.body as AuthResponseDto;
    };
    owner = await register('a');
    other = await register('b');
  });

  beforeEach(async () => {
    await db!.getRepository(FavouriteLine).delete({
      userId: In([owner.user.userId, other.user.userId]),
    });
  });

  afterAll(async () => {
    try {
      if (db?.isInitialized) {
        try {
          await db.getRepository(User).delete({ email: In(emails) });
        } finally {
          await db.getRepository(Agency).delete({ agencyId });
        }
      }
    } finally {
      if (app) await app.close();
      else await moduleRef?.close();
    }
  });

  it.each(['get', 'post', 'patch', 'delete'] as const)(
    'requires authentication for %s',
    async (method) => {
      const path = method === 'get' || method === 'post' ? PATH : linePath();
      await http()[method](path).expect(401);
    },
  );

  it('returns an empty list for a new user', async () => {
    await list().expect(200, []);
  });

  it('copies the short name and color and canonicalizes an uppercase UUID', async () => {
    const expected = {
      routeId: shortLine.routeId,
      name: shortLine.routeShortName,
      color: shortLine.routeColor,
      line: shortLine,
    };
    await save({ routeId: shortLine.routeId.toUpperCase() }).expect(
      201,
      expected,
    );
    await list().expect(200, [expected]);
  });

  it('uses the full long name when the short name is absent', async () => {
    await save({ routeId: longLine.routeId }).expect(201, {
      routeId: longLine.routeId,
      name: longLine.routeLongName,
      color: longLine.routeColor,
      line: longLine,
    });
  });

  it('persists sanitized custom names and lists favourites by name', async () => {
    await save({ routeId: shortLine.routeId, name: 'Zulu' }).expect(201);
    const { body } = await save({
      routeId: longLine.routeId,
      name: '  Alpha\t  Express  ',
      color: 0,
    }).expect(201);
    expect(body).toEqual({
      routeId: longLine.routeId,
      name: 'Alpha Express',
      color: 0,
      line: longLine,
    });

    const response = await list().expect(200);
    expect(response.body).toEqual([
      body,
      {
        routeId: shortLine.routeId,
        name: 'Zulu',
        color: shortLine.routeColor,
        line: shortLine,
      },
    ]);
  });

  it('rejects duplicate saves without overwriting the existing favourite', async () => {
    const original = await save({
      routeId: shortLine.routeId,
      name: 'Original',
      color: 0,
    }).expect(201);
    await save({
      routeId: shortLine.routeId,
      name: 'Replacement',
      color: MAX_COLOR,
    }).expect(409);
    await list().expect(200, [original.body]);
  });

  it('creates exactly one favourite when duplicate POSTs overlap', async () => {
    const responses = await Promise.all([
      save({ routeId: shortLine.routeId, name: 'First' }),
      save({ routeId: shortLine.routeId, name: 'Second' }),
    ]);
    expect(responses.map(({ status }) => status).sort((a, b) => a - b)).toEqual(
      [201, 409],
    );
    await list().expect(200, [
      responses.find(({ status }) => status === 201)!.body,
    ]);
  });

  it('edits only supplied fields, ignores routeId in PATCH, and accepts an empty PATCH', async () => {
    await save({ routeId: shortLine.routeId, color: 0 }).expect(201);

    const renamed = await patch({
      name: '   Work\n   commute   ',
      routeId: longLine.routeId,
    }).expect(200);
    expect(renamed.body).toEqual({
      routeId: shortLine.routeId,
      name: 'Work commute',
      color: 0,
      line: shortLine,
    });
    const recolored = { ...(renamed.body as object), color: MAX_COLOR };
    await patch({ color: MAX_COLOR }).expect(200, recolored);
    await patch({}).expect(200, recolored);
    await list().expect(200, [recolored]);
  });

  it('keeps both edits when independent PATCHes overlap', async () => {
    await save({ routeId: shortLine.routeId }).expect(201);
    await Promise.all([
      patch({ name: 'Renamed' }).expect(200),
      patch({ color: 42 }).expect(200),
    ]);
    await list().expect(200, [
      {
        routeId: shortLine.routeId,
        name: 'Renamed',
        color: 42,
        line: shortLine,
      },
    ]);
  });

  it('keeps a favourite deleted when PATCH overlaps DELETE', async () => {
    await save({ routeId: shortLine.routeId }).expect(201);
    const [edit] = await Promise.all([
      patch({ name: 'Renamed' }),
      http().delete(linePath()).set(auth()).expect(204),
    ]);
    expect([200, 404]).toContain(edit.status);
    await list().expect(200, []);
  });

  it('returns 404 for unknown routes and for unsaved favourites', async () => {
    const unknownRoute = randomUUID();
    await save({ routeId: unknownRoute }).expect(404);
    await patch({ name: 'Renamed' }, unknownRoute).expect(404);
    await patch({}).expect(404);
    await http().delete(linePath()).set(auth()).expect(404);
  });

  it('deletes a favourite and allows the same line to be saved again', async () => {
    await save({ routeId: shortLine.routeId }).expect(201);
    const deleted = await http().delete(linePath()).set(auth()).expect(204);
    expect(deleted.text).toBe('');
    await list().expect(200, []);
    await patch({ color: 0 }).expect(404);
    await http().delete(linePath()).set(auth()).expect(404);
    await save({ routeId: shortLine.routeId }).expect(201);
  });

  it('scopes reads, edits, deletes, and duplicates to the authenticated user', async () => {
    const first = await save({
      routeId: shortLine.routeId,
      name: 'Owner',
    }).expect(201);
    await list(other).expect(200, []);
    await http()
      .patch(linePath())
      .set(auth(other))
      .send({ color: 0 })
      .expect(404);
    await http().delete(linePath()).set(auth(other)).expect(404);

    const second = await save(
      { routeId: shortLine.routeId, name: 'Other', color: 0 },
      other,
    ).expect(201);
    await list(other).expect(200, [second.body]);
    await http().delete(linePath()).set(auth(other)).expect(204);
    await list().expect(200, [first.body]);
  });

  it('rejects missing or malformed route IDs', async () => {
    await save({}).expect(400);
    await save({ routeId: 'invalid' }).expect(400);
    await patch({ color: 0 }, 'invalid').expect(400);
    await http().delete(linePath('invalid')).set(auth()).expect(400);
  });

  it.each([
    ['null name', { name: null }],
    ['blank name', { name: ' \t ' }],
    ['overlong name', { name: 'a'.repeat(51) }],
    ['non-string name', { name: 12 }],
    ['null color', { color: null }],
    ['negative color', { color: -1 }],
    ['out-of-range color', { color: MAX_COLOR + 1 }],
    ['fractional color', { color: 1.5 }],
    ['string color', { color: '255' }],
  ])('rejects %s on POST and PATCH', async (_label, fields) => {
    await save({ routeId: shortLine.routeId, ...fields }).expect(400);
    const original = await save({ routeId: shortLine.routeId }).expect(201);
    await patch(fields).expect(400);
    await list().expect(200, [original.body]);
  });
});
