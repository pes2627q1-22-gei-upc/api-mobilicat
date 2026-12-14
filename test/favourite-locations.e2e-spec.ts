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
import { DockingStation } from '../src/database/entities/gbfs/docking-station.entity';
import { Agency } from '../src/database/entities/gtfs/agency.entity';
import { Stop } from '../src/database/entities/gtfs/stop.entity';
import { FavouriteLocation } from '../src/database/entities/user/favourite-location.entity';
import { FavouriteStop } from '../src/database/entities/user/favourite-stop.entity';
import { User } from '../src/database/entities/user/user.entity';
import { AuthModule } from '../src/modules/auth/auth.module';
import type { AuthResponseDto } from '../src/modules/auth/dto/auth-response.dto';
import type { FavouriteLocationResponseDto } from '../src/modules/favourite-locations/dto/favourite-location-response.dto';
import { FavouriteLocationsModule } from '../src/modules/favourite-locations/favourite-locations.module';
import { FavouriteStationsModule } from '../src/modules/favourite-stations/favourite-stations.module';

// For a running API, set FAVOURITE_LOCATIONS_E2E_URL and point DATABASE_*
// (or .env) at the same PostGIS database. Otherwise, Jest starts Nest locally.
const baseUrl = process.env.FAVOURITE_LOCATIONS_E2E_URL;
const PATH = '/me/favourite-locations';
const STATIONS_PATH = '/me/favourite-stations';
const MAX_COLOR = 0xffffffff;
const original = { name: 'Home', color: MAX_COLOR, lat: 41.3851, lon: 2.1734 };
const moved = { lat: 41.4036, lon: 2.1744 };

const point = ({ lat, lon }: { lat: number; lon: number }) => ({
  type: 'Point' as const,
  coordinates: [lon, lat],
});

describe('/me/favourite-locations (e2e)', () => {
  const runId = randomUUID();
  const emails = ['owner', 'other'].map(
    (label) => `favourite-locations-${runId}-${label}@example.com`,
  );

  let app: INestApplication<App> | undefined;
  let moduleRef: TestingModule | undefined;
  let db: DataSource;
  let owner: AuthResponseDto;
  let other: AuthResponseDto;

  const http = () => request(baseUrl ?? app!.getHttpServer());
  const auth = (account = owner) => ({
    Authorization: `Bearer ${account.accessToken}`,
  });
  const itemPath = (id: string) => `${PATH}/${id}`;
  const list = (account = owner) => http().get(PATH).set(auth(account));
  const post = (body: object, account = owner) =>
    http().post(PATH).set(auth(account)).send(body);
  const patch = (id: string, body: object, account = owner) =>
    http().patch(itemPath(id)).set(auth(account)).send(body);
  const remove = (id: string, account = owner) =>
    http().delete(itemPath(id)).set(auth(account));
  const favourites = () => db.getRepository(FavouriteLocation);

  async function save(fields: Partial<typeof original> = {}, account = owner) {
    const { body } = await post({ ...original, ...fields }, account).expect(
      201,
    );
    return body as FavouriteLocationResponseDto;
  }

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
        DatabaseModule,
        ...(baseUrl
          ? []
          : [AuthModule, FavouriteLocationsModule, FavouriteStationsModule]),
      ],
    }).compile();
    db = moduleRef.get(DataSource);
    if (!baseUrl) {
      app = moduleRef.createNestApplication();
      setupApp(app);
      await app.init();
    }
    const register = async (email: string, index: number) => {
      const { body } = await http()
        .post('/auth/register')
        .send({
          nickname: `e2e_loc_${runId.replaceAll('-', '').slice(0, 18)}_${index}`,
          email,
          password: randomUUID(),
        })
        .expect(201);
      return body as AuthResponseDto;
    };
    [owner, other] = await Promise.all(emails.map(register));
  });

  afterEach(async () => {
    if (!owner || !other) return;
    await favourites().delete({
      userId: In([owner.user.userId, other.user.userId]),
    });
  });

  afterAll(async () => {
    try {
      if (db?.isInitialized) {
        await db.getRepository(User).delete({ email: In(emails) });
        await db.getRepository(Agency).delete({ agencyId: runId });
      }
    } finally {
      if (app) await app.close();
      else await moduleRef?.close();
    }
  });

  it.each(['get', 'post', 'patch', 'delete'] as const)(
    'requires authentication for %s',
    async (method) => {
      const path =
        method === 'patch' || method === 'delete' ? itemPath(runId) : PATH;
      await http()[method](path).expect(401);
    },
  );

  it('creates, lists, renames, recolors, moves, and deletes a point', async () => {
    await list().expect(200, []);
    const saved = await save({ name: '  My\t  home  ' });
    const { favouriteLocationId: id } = saved;
    expect(id).toMatch(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
    expect(saved).toEqual({
      favouriteLocationId: id,
      name: 'My home',
      color: MAX_COLOR,
      geom: point(original),
    });

    await list().expect(200, [saved]);

    const renamed = {
      favouriteLocationId: id,
      name: 'My office',
      color: MAX_COLOR,
      geom: point(original),
    };
    await patch(id.toUpperCase(), { name: ' My\n office ' }).expect(
      200,
      renamed,
    );
    const recolored = { ...renamed, color: 0 };
    await patch(id, { color: 0 }).expect(200, recolored);
    const relocated = { ...recolored, geom: point(moved) };
    await patch(id, moved).expect(200, relocated);
    await patch(id, {}).expect(200, relocated);
    await list().expect(200, [relocated]);
    expect(
      await favourites().findOneBy({ favouriteLocationId: id }),
    ).toMatchObject({ geom: point(moved) });

    const deleted = await remove(id).expect(204);
    expect(deleted.text).toBe('');
    expect(await favourites().existsBy({ favouriteLocationId: id })).toBe(
      false,
    );
    await list().expect(200, []);
    await patch(id, {}).expect(404);
    await remove(id).expect(404);
  });

  it('rejects the very same point twice for a user and sorts by name', async () => {
    const zulu = await save({ name: 'Zulu' });
    await post({ ...original, name: 'Alpha' }).expect(409);
    const alpha = await save({ name: 'Alpha', ...moved });
    expect(alpha.favouriteLocationId).not.toBe(zulu.favouriteLocationId);
    await list().expect(200, [alpha, zulu]);
    // Moving onto the other point is a conflict too, and changes nothing
    await patch(alpha.favouriteLocationId, original).expect(409);
    await list().expect(200, [alpha, zulu]);
    // A point a bit further away is another point
    await save({ name: 'Near', lat: original.lat + 0.00001 });
    await remove(alpha.favouriteLocationId).expect(204);
    await patch(zulu.favouriteLocationId, moved).expect(200);
  });

  it('isolates owners even when both save the same coordinates', async () => {
    const saved = await save();
    await list(other).expect(200, []);
    const otherSaved = await save({}, other);
    await patch(saved.favouriteLocationId, moved, other).expect(404);
    await remove(saved.favouriteLocationId, other).expect(404);
    await list().expect(200, [saved]);
    await list(other).expect(200, [otherSaved]);
  });

  it('keeps favourite stations and favourite locations apart', async () => {
    await db.getRepository(Agency).insert({
      agencyId: runId,
      agencyName: 'Favourite locations E2E',
      agencyUrl: 'https://example.com',
      agencyTimezone: 'Europe/Madrid',
    });
    const stopId = randomUUID();
    const dockId = randomUUID();
    await db.getRepository(Stop).insert({
      stopId,
      agencyId: runId,
      sourceId: 'stop',
      stopName: 'Test stop',
      geom: point(original),
    });
    await db.getRepository(DockingStation).insert({
      stationId: dockId,
      agencyId: runId,
      sourceId: 'dock',
      name: 'Test bike dock',
      geom: point(original),
    });
    for (const [stationId, name] of [
      [stopId, 'Stop'],
      [dockId, 'Dock'],
    ]) {
      await http()
        .post(STATIONS_PATH)
        .set(auth())
        .send({ stationId, name, color: 0 })
        .expect(201);
    }
    // The same point as the stop and the station: a favourite location is
    // its own thing
    const saved = await save();
    await list().expect(200, [saved]);
    const stationFavourites = await http()
      .get(STATIONS_PATH)
      .set(auth())
      .expect(200);
    expect(stationFavourites.body).toEqual([
      expect.objectContaining({
        stationId: dockId,
        name: 'Dock',
        geom: point(original),
      }),
      expect.objectContaining({
        stationId: stopId,
        name: 'Stop',
        geom: point(original),
      }),
    ]);

    // The ids of stations are not favourite locations
    for (const stationId of [stopId, dockId]) {
      await patch(stationId, moved).expect(404);
      await remove(stationId).expect(404);
    }

    // Deleting the stop deletes its favourite (and nothing else)
    await db.getRepository(Stop).delete({ stopId });
    expect(await db.getRepository(FavouriteStop).existsBy({ stopId })).toBe(
      false,
    );
    const afterDelete = await http().get(STATIONS_PATH).set(auth()).expect(200);
    expect(afterDelete.body).toEqual([
      expect.objectContaining({ stationId: dockId }),
    ]);
    await list().expect(200, [saved]);
  });

  it('rejects malformed IDs before looking up a favourite', async () => {
    await patch('bad-id', {}).expect(400);
    await remove('bad-id').expect(400);
    await patch(runId, {}).expect(404);
    await remove(runId).expect(404);
  });

  it.each(['name', 'color', 'lat', 'lon'] as const)(
    'requires %s when creating a favourite',
    async (field) => {
      const body: Partial<typeof original> = { ...original };
      delete body[field];
      await post(body).expect(400);
      await list().expect(200, []);
    },
  );

  it.each([
    ['blank name', { name: ' \t ' }],
    ['overlong name', { name: 'x'.repeat(51) }],
    ['null name', { name: null }],
    ['null color', { color: null }],
    ['negative color', { color: -1 }],
    ['out-of-range color', { color: MAX_COLOR + 1 }],
    ['fractional color', { color: 1.5 }],
    ['string color', { color: '255' }],
    ['null coordinate', { lat: null, lon: original.lon }],
    ['string coordinate', { lat: String(original.lat), lon: original.lon }],
    ['invalid latitude', { lat: 91, lon: original.lon }],
    ['invalid longitude', { lat: original.lat, lon: 181 }],
    ['point outside the service area', { lat: 40.4168, lon: -3.7038 }],
  ])('rejects %s on POST and PATCH', async (_label, fields) => {
    await post({ ...original, ...fields }).expect(400);
    await list().expect(200, []);
    const saved = await save();
    await patch(saved.favouriteLocationId, fields).expect(400);
    await list().expect(200, [saved]);
  });

  it('requires both coordinates even when other PATCH fields are valid', async () => {
    const saved = await save();
    const id = saved.favouriteLocationId;
    await patch(id, { lat: moved.lat, name: 'No partial edit' }).expect(400);
    await patch(id, { lon: moved.lon, color: 0 }).expect(400);
    await list().expect(200, [saved]);
  });

  it('keeps independent edits when PATCH requests overlap', async () => {
    const saved = await save();
    const id = saved.favouriteLocationId;
    const [renamed, relocated] = await Promise.all([
      patch(id, { name: 'Renamed' }).expect(200),
      patch(id, { color: 0, ...moved }).expect(200),
    ]);
    expect(renamed.body).toMatchObject({
      favouriteLocationId: id,
      name: 'Renamed',
    });
    expect(relocated.body).toMatchObject({
      favouriteLocationId: id,
      color: 0,
      geom: point(moved),
    });
    await list().expect(200, [
      {
        favouriteLocationId: id,
        name: 'Renamed',
        color: 0,
        geom: point(moved),
      },
    ]);
  });

  it('does not resurrect a favourite when PATCH overlaps DELETE', async () => {
    const { favouriteLocationId: id } = await save();
    const [edit] = await Promise.all([
      patch(id, { name: 'Renamed', ...moved }),
      remove(id).expect(204),
    ]);
    expect([200, 404]).toContain(edit.status);
    await list().expect(200, []);
    expect(await favourites().existsBy({ favouriteLocationId: id })).toBe(
      false,
    );
  });
});
