import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/common/setup-app';
import { TAgencyType, TStatus } from '../src/database/enums';
import { OtpService } from '../src/modules/otp/otp.service';
import type { ProviderResponseDto } from '../src/modules/providers/dto/provider-response.dto';
import type { StationResponseDto } from '../src/modules/stations/dto/station-response.dto';
import { BikeSharingSyncService } from '../src/modules/sync/bike-sharing/bike-sharing-sync.service';
import { SyncService } from '../src/modules/sync/sync.service';

type Station = StationResponseDto;

const NETWORKS = ['bicing', 'ambici'] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Requires PostGIS and an OTP_URL with the Bicing and AMBici GBFS feeds loaded.
// The sync upserts real feed data, so point DATABASE_* at a test database.
describe('Bike sharing stations (e2e)', () => {
  let app: INestApplication<App>;
  let sync: BikeSharingSyncService;
  let bikeProviders: Record<string, ProviderResponseDto>;
  let groups: Record<string, Station[]>;
  let anchor: Station;
  let ambiciStation: Station;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      // Wait for the real GBFS import without racing the background GTFS sync.
      .overrideProvider(SyncService)
      .useValue({})
      .compile();

    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.listen(0, '127.0.0.1');

    sync = app.get(BikeSharingSyncService);
    await sync.sync();

    const { body: providers } = await request(app.getHttpServer())
      .get('/providers')
      .expect(200);
    const allProviders = Object.values(
      providers as Record<string, ProviderResponseDto>,
    );
    bikeProviders = Object.fromEntries(
      NETWORKS.map((network) => {
        const provider = allProviders.find((item) => item.sourceId === network);
        if (!provider) throw new Error(`Missing synced provider: ${network}`);
        return [network, provider];
      }),
    );

    const { body } = await request(app.getHttpServer())
      .get('/stations')
      .expect(200);
    groups = body as Record<string, Station[]>;
    const bicing = groups[bikeProviders.bicing.agencyId]?.find(
      (station) => station.sourceId === '1',
    );
    const ambici = groups[bikeProviders.ambici.agencyId]?.find(
      (station) => station.rentalUris?.web,
    );
    if (!bicing || !ambici) {
      throw new Error(
        'Expected Bicing station 1 and an AMBici station with rental links',
      );
    }
    anchor = bicing;
    ambiciStation = ambici;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('publishes the synced networks and groups each station under its provider', () => {
    for (const network of NETWORKS) {
      const provider = bikeProviders[network];
      expect(provider.agencyType).toBe(TAgencyType.BIKE_SHARING);
      expect(provider.agencyId).toMatch(UUID);

      const stations = groups[provider.agencyId];
      expect(stations.length).toBeGreaterThan(0);
      expect(new Set(stations.map((station) => station.sourceId)).size).toBe(
        stations.length,
      );
      for (const station of stations) {
        expect(station.agencyId).toBe(provider.agencyId);
        expect(station.stationId).toMatch(UUID);
        expect(station).not.toHaveProperty('distance');
      }
    }
  });

  it('lists only the requested agency and returns the same station IDs as the grouped list', async () => {
    const { body } = await request(app.getHttpServer())
      .get(`/stations/${anchor.agencyId}`)
      .expect(200);
    const ids = (stations: Station[]) =>
      stations.map(({ stationId }) => stationId).sort();

    expect(ids(body as Station[])).toEqual(ids(groups[anchor.agencyId]));
    expect(
      (body as Station[]).every(({ agencyId }) => agencyId === anchor.agencyId),
    ).toBe(true);
  });

  it('returns station geometry, live availability and operator-specific rental links', async () => {
    const inventory = await app.get(OtpService).getRentalStations();
    for (const [network, expected] of [
      ['bicing', anchor],
      ['ambici', ambiciStation],
    ] as const) {
      const source = inventory.find(
        ({ stationId }) => stationId === `${network}:${expected.sourceId}`,
      );
      if (!source)
        throw new Error(`OTP inventory is missing station ${expected.name}`);
      const { body } = await request(app.getHttpServer())
        .get(`/stations/${expected.agencyId}/${expected.stationId}`)
        .expect(200);
      const station = body as Station;
      expect(station).toMatchObject({
        stationId: expected.stationId,
        agencyId: expected.agencyId,
        sourceId: expected.sourceId,
        name: source.name.trim(),
        capacity: source.capacity,
        geom: { type: 'Point' },
        rentalUris: expected.rentalUris,
      });
      const [lon, lat] = station.geom.coordinates;
      expect(lon).toBeCloseTo(source.lon, 6);
      expect(lat).toBeCloseTo(source.lat, 6);
      expect(station.status).toMatchObject({
        numBikesAvailable: expect.any(Number),
        numDocksAvailable: expect.any(Number),
        vehicleTypesAvailable: expect.any(Object),
        vehicleDocksAvailable: expect.any(Object),
        isRenting: expect.any(Boolean),
        isReturning: expect.any(Boolean),
      });
      expect(Object.values(TStatus)).toContain(station.status?.status);
    }
    expect(anchor.rentalUris).toBeNull();
    expect(ambiciStation.rentalUris?.web).toMatch(/^https:\/\//);
  });

  it('uses the default 500 m radius and orders nearby results by distance', async () => {
    const [lon, lat] = anchor.geom.coordinates;
    const server = app.getHttpServer();
    const [grouped, agency, tight] = await Promise.all([
      request(server).get('/stations').query({ lat, lon }).expect(200),
      request(server)
        .get(`/stations/${anchor.agencyId}`)
        .query({ lat, lon, radius: 500 })
        .expect(200),
      request(server)
        .get(`/stations/${anchor.agencyId}`)
        .query({ lat, lon, radius: 1 })
        .expect(200),
    ]);
    const nearby = (grouped.body as Record<string, Station[]>)[anchor.agencyId];
    expect(nearby.length).toBeGreaterThan(1);
    expect(nearby[0]).toMatchObject({
      stationId: anchor.stationId,
      distance: 0,
    });
    const withDistance = (stations: Station[]) =>
      stations.map(({ stationId, distance }) => ({ stationId, distance }));
    expect(withDistance(agency.body as Station[])).toEqual(
      withDistance(nearby),
    );
    expect(withDistance(tight.body as Station[])).toEqual([
      { stationId: anchor.stationId, distance: 0 },
    ]);
    let previous = 0;
    for (const { distance } of nearby) {
      expect(distance).toBeGreaterThanOrEqual(previous);
      expect(distance).toBeLessThanOrEqual(500);
      previous = distance!;
    }
  });

  it('returns no stations at a valid point far from both networks', async () => {
    const response = await request(app.getHttpServer())
      .get('/stations')
      .query({ lat: 41.6176, lon: 0.62, radius: 1 })
      .expect(200);
    expect(response.body).toEqual({});
  });

  it.each([
    { lat: 41.4 },
    { lon: 2.17 },
    { lat: 'nope', lon: 2.17 },
    { lat: 0, lon: 0 },
    { lat: 41.4, lon: 2.17, radius: 5001 },
    { lat: 41.4, lon: 2.17, radius: 0 },
    { lat: 41.4, lon: 2.17, radius: 1.5 },
  ])('rejects invalid nearby query %j', async (query) => {
    await request(app.getHttpServer())
      .get('/stations')
      .query(query)
      .expect(400);
  });

  it('rejects malformed agency and station IDs', async () => {
    const server = app.getHttpServer();
    await request(server).get('/stations/nope').expect(400);
    await request(server).get(`/stations/${anchor.agencyId}/nope`).expect(400);
  });

  it('returns 404 for unknown IDs and stations from another agency', async () => {
    const server = app.getHttpServer();
    await request(server).get(`/stations/${randomUUID()}`).expect(404);
    await request(server)
      .get(`/stations/${anchor.agencyId}/${randomUUID()}`)
      .expect(404);
    await request(server)
      .get(`/stations/${ambiciStation.agencyId}/${anchor.stationId}`)
      .expect(404);
  });

  it('preserves public station IDs when the feeds are imported again', async () => {
    await sync.sync();
    for (const station of [anchor, ambiciStation]) {
      const response = await request(app.getHttpServer())
        .get(`/stations/${station.agencyId}/${station.stationId}`)
        .expect(200);
      expect(response.body).toMatchObject({ sourceId: station.sourceId });
    }
  });
});
