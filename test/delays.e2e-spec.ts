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
import { ArrivalReport } from '../src/database/entities/community/arrival-report.entity';
import { Agency } from '../src/database/entities/gtfs/agency.entity';
import { DelayHistory } from '../src/database/entities/gtfs/delay-history.entity';
import { Route } from '../src/database/entities/gtfs/route.entity';
import { StopRoute } from '../src/database/entities/gtfs/stop-route.entity';
import { Stop } from '../src/database/entities/gtfs/stop.entity';
import { Location } from '../src/database/entities/location/location.entity';
import { TArrivalMatchMethod, TRoute } from '../src/database/enums';
import { CommunityDelaysService } from '../src/modules/delays/community-delays.service';
import { DelayHistoryService } from '../src/modules/delays/delay-history.service';
import type { LinePunctualityResponseDto } from '../src/modules/delays/dto/line-punctuality-response.dto';
import { DelaysModule } from '../src/modules/delays/delays.module';

// Runs against the real database. Only its own fixtures are deleted.
describe('Delays (e2e)', () => {
  const agencyId = randomUUID();
  const routeId = randomUUID();
  const stopId = randomUUID();
  // Monday, 08:00 in Barcelona
  const MONDAY_8 = Date.parse('2026-12-14T07:00:00Z');

  let app: INestApplication<App>;
  let db: DataSource;

  const departures = (delays: number[], start = MONDAY_8) =>
    delays.map((delaySeconds, index) => ({
      routeId,
      stopId,
      scheduledAt: new Date(start + index * 1000),
      delaySeconds,
    }));
  const ask = (at: string, line = routeId) =>
    request(app.getHttpServer())
      .get(`/delays/${agencyId}/${line}/${stopId}`)
      .query({ at });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
        DatabaseModule,
        DelaysModule,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    db = moduleRef.get(DataSource);

    await db.getRepository(Agency).insert({
      agencyId,
      agencyName: 'Delays E2E',
      agencyUrl: 'https://example.com',
      agencyTimezone: 'Europe/Madrid',
    });
    await db.getRepository(Route).insert({
      routeId,
      agencyId,
      sourceId: 'L1',
      routeShortName: 'L1',
      routeType: TRoute.SUBWAY,
    });
    await db.getRepository(Stop).save({
      locationId: stopId,
      location: {
        locationId: stopId,
        geom: { type: 'Point', coordinates: [2.17, 41.38] },
      },
      agencyId,
      sourceId: 'S1',
      stopName: 'Delays E2E',
    });
    await db.getRepository(StopRoute).insert({ stopId, routeId });
  });

  afterAll(async () => {
    if (db?.isInitialized) {
      await db.getRepository(Agency).delete({ agencyId });
      await db.getRepository(Location).delete({ locationId: stopId });
    }
    await app?.close();
  });

  it('keeps the latest 30 delays and predicts with them', async () => {
    const history = app.get(DelayHistoryService);
    await ask('2026-12-14T08:30:00+01:00')
      .expect(200)
      .expect(({ body }: { body: { expectedDelay: unknown } }) =>
        expect(body.expectedDelay).toBeNull(),
      );

    await history.append(departures(Array<number>(20).fill(-30)));
    await history.append(
      departures(Array<number>(25).fill(120), MONDAY_8 + 60_000),
    );
    const [slot] = await db.getRepository(DelayHistory).findBy({ routeId });
    expect(slot).toMatchObject({ weekday: 1, timeBand: 4 });
    expect(slot.delays).toEqual([
      ...Array<number>(5).fill(-30),
      ...Array<number>(25).fill(120),
    ]);

    // More than the limit at once
    await history.append(
      departures(
        Array.from({ length: 40 }, (_, i) => i),
        MONDAY_8 + 2 * 60 * 60 * 1000,
      ),
    );
    const later = await db
      .getRepository(DelayHistory)
      .findOneByOrFail({ routeId, timeBand: 5 });
    expect(later.delays).toEqual(Array.from({ length: 30 }, (_, i) => i + 10));

    const monday = await ask('2026-12-14T09:30:00+01:00').expect(200);
    expect(monday.body).toEqual({
      agencyId,
      routeId,
      stopId,
      at: '2026-12-14T08:30:00.000Z',
      expectedDelay: {
        seconds: 120,
        sampleSize: 30,
        basis: 'WEEKDAY_AND_TIME',
      },
    });
    const tuesday = await ask('2026-12-15T09:30:00+01:00').expect(200);
    expect(tuesday.body).toMatchObject({ expectedDelay: { basis: 'TIME' } });
  });

  it('adds each reported call once, when it gets no more reports', async () => {
    const community = app.get(CommunityDelaysService);
    // A Saturday, far ahead so that a running API does not take the reports
    const scheduled = Date.parse('2099-12-12T17:00:00Z');
    const report = (
      tripSourceId: string,
      seconds: number[],
      isAmbiguous = false,
    ) =>
      db.getRepository(ArrivalReport).insert(
        seconds.map((offset) => ({
          routeId,
          stopId,
          tripSourceId,
          serviceDate: '2099-12-12',
          stopSequence: 4,
          scheduledAt: new Date(scheduled),
          scheduledDepartureAt: new Date(scheduled),
          observedAt: new Date(scheduled + offset * 1000),
          matchMethod: TArrivalMatchMethod.TIME,
          isAmbiguous,
        })),
      );
    const saved = () =>
      db.getRepository(DelayHistory).findOneBy({ routeId, weekday: 6 });

    await report('T1', [100, 140, 900]);
    await report('T2', [200], true);
    // The last report of T1 is 4 minutes old; T2 is left out
    await community.addSettled(new Date(scheduled + (900 + 240) * 1000));
    expect(await saved()).toBeNull();

    await community.addSettled(new Date(scheduled + (900 + 301) * 1000));
    await community.addSettled(new Date(scheduled + (900 + 600) * 1000));
    expect(await saved()).toMatchObject({ timeBand: 9, delays: [140] });
    expect(
      await db
        .getRepository(ArrivalReport)
        .countBy({ routeId, inDelayHistory: false }),
    ).toBe(0);
  });

  it('answers the percentage on time of each day with enough data', async () => {
    const history = app.get(DelayHistoryService);
    const wednesday = MONDAY_8 + 2 * 24 * 60 * 60 * 1000;
    const thursday = wednesday + 24 * 60 * 60 * 1000;
    // On time: from 2 minutes early to 5 late, both included
    await history.append(
      departures(
        [-120, 0, 0, 0, 0, 0, 300, 301, -121, 900, 900, 900],
        wednesday,
      ),
    );
    await history.append(departures(Array<number>(9).fill(0), thursday));

    const server = app.getHttpServer();
    const { body } = await request(server)
      .get(`/delays/${agencyId}/${routeId}`)
      .expect(200);
    const { days } = body as LinePunctualityResponseDto;
    expect(days).toContainEqual({
      weekday: 3,
      onTimePercentage: 58,
      sampleSize: 12,
    });
    // Too few on Thursday
    expect(days.map(({ weekday }) => weekday)).toEqual([1, 3]);

    await request(server)
      .get(`/delays/${agencyId}/${randomUUID()}`)
      .expect(404);
  });

  it('skips a line that was deleted in the meantime', async () => {
    const history = app.get(DelayHistoryService);
    const gone = { ...departures([60])[0], routeId: randomUUID() };
    await expect(history.append([gone])).resolves.toBeUndefined();
  });

  it('answers 404 for a line that does not call there and 400 for a bad time', async () => {
    await ask('2026-12-14T08:30:00+01:00', randomUUID()).expect(404);
    await ask('2026-12-14T08:30:00').expect(400);
  });
});
