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
import { Route } from '../src/database/entities/gtfs/route.entity';
import { Stop } from '../src/database/entities/gtfs/stop.entity';
import { Location } from '../src/database/entities/location/location.entity';
import {
  TArrivalMatchMethod,
  TArrivalReportStatus,
  TRoute,
} from '../src/database/enums';
import { ArrivalReportsFeedService } from '../src/modules/arrival-reports/arrival-reports-feed.service';
import { ArrivalReportsModule } from '../src/modules/arrival-reports/arrival-reports.module';
import { AuthModule } from '../src/modules/auth/auth.module';

interface FeedJson {
  entity?: {
    id: string;
    tripUpdate: {
      stopTimeUpdate: {
        stopSequence: number;
        arrival: { time: number };
      }[];
    };
  }[];
}

// Runs against the real database. Only its own fixtures are deleted.
describe('Arrival reports feed (e2e)', () => {
  const agencyId = randomUUID();
  const routeId = randomUUID();
  const stopId = randomUUID();
  // Unique, so reports already in the database do not mix in
  const tripSourceId = `e2e-${randomUUID()}`;
  const scheduledAt = new Date(Math.floor(Date.now() / 60_000) * 60_000);

  let app: INestApplication<App>;
  let db: DataSource;

  /** Anonymous reports of one call, `seconds` after its scheduled arrival. */
  const report = (stopSequence: number, ...seconds: number[]) =>
    db.getRepository(ArrivalReport).insert(
      seconds.map((offset) => ({
        userId: null,
        routeId,
        stopId,
        tripSourceId,
        serviceDate: '2026-12-13',
        stopSequence,
        scheduledAt,
        scheduledDepartureAt: scheduledAt,
        observedAt: new Date(scheduledAt.getTime() + offset * 1000),
        matchMethod: TArrivalMatchMethod.TIME,
        status: TArrivalReportStatus.PUBLISHED,
      })),
    );

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
        DatabaseModule,
        AuthModule,
        ArrivalReportsModule,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    db = moduleRef.get(DataSource);

    await db.getRepository(Agency).insert({
      agencyId,
      agencyName: 'Arrival reports E2E',
      agencyUrl: 'https://example.com',
      agencyTimezone: 'Europe/Madrid',
      otpFeedId: 'generalitat',
    });
    await db.getRepository(Route).insert({
      routeId,
      agencyId,
      sourceId: 'L1',
      routeShortName: 'L1',
      routeType: TRoute.BUS,
    });
    await db.getRepository(Stop).save({
      locationId: stopId,
      location: {
        locationId: stopId,
        geom: { type: 'Point', coordinates: [2.17, 41.38] },
      },
      agencyId,
      sourceId: 'S1',
      stopName: 'Arrival reports E2E',
    });
  });

  afterAll(async () => {
    if (db?.isInitialized) {
      // Cascades to the route and its reports
      await db.getRepository(Agency).delete({ agencyId });
      await db.getRepository(Location).delete({ locationId: stopId });
    }
    await app?.close();
  });

  it('publishes the midpoint median of the reported arrivals', async () => {
    // Two reports: the midpoint of +33 s and +63 s
    await report(4, 33, 63);
    // Three reports at a later stop: the middle one
    await report(5, 120, 150, 400);
    await app.get(ArrivalReportsFeedService).refresh();

    const { body } = await request(app.getHttpServer())
      .get('/gtfs-rt/generalitat/trip-updates.json')
      .expect(200);
    const feed = body as FeedJson;
    const entity = feed.entity?.find(({ id }) =>
      id.startsWith(`${tripSourceId}|`),
    );
    // The feed keeps the furthest stop of the trip
    expect(entity?.tripUpdate.stopTimeUpdate).toEqual([
      expect.objectContaining({
        stopSequence: 5,
        arrival: { time: scheduledAt.getTime() / 1000 + 150 },
      }),
    ]);

    // Without stop 5, the stop with two reports
    await db
      .getRepository(ArrivalReport)
      .delete({ tripSourceId, stopSequence: 5 });
    await app.get(ArrivalReportsFeedService).refresh();
    const after = await request(app.getHttpServer())
      .get('/gtfs-rt/generalitat/trip-updates.json')
      .expect(200);
    const update = (after.body as FeedJson).entity?.find(({ id }) =>
      id.startsWith(`${tripSourceId}|`),
    )?.tripUpdate.stopTimeUpdate[0];
    expect(update).toMatchObject({
      stopSequence: 4,
      arrival: { time: scheduledAt.getTime() / 1000 + 48 },
    });
  });
});
