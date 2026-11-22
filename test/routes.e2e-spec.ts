import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { validateEnv } from '../src/config/env.validation';
import { DatabaseModule } from '../src/database/database.module';
import { setupApp } from '../src/common/setup-app';
import type { RoutesResponseDto } from '../src/modules/routes/dto/routes-response.dto';
import type { TransitStretchResponseDto } from '../src/modules/routes/dto/stretch-response.dto';
import { OTP_ID } from '../src/modules/favourite-routes/dto/otp-itinerary.dto';
import { StretchMode } from '../src/modules/routes/enums/stretch-mode.enum';
import { RoutesModule } from '../src/modules/routes/routes.module';

// Runs against the real database and route planner at OTP_URL, with the
// Barcelona feeds loaded. Plaça de Catalunya → Sagrada Família: a few metro
// stops, always served during the day.
const FROM = '41.3870,2.1700';
const TO = '41.4036,2.1744';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Next weekday at 10:00 in Barcelona, inside the loaded timetables. */
function nextWeekdayMorning(): string {
  const day = new Date();
  do {
    day.setUTCDate(day.getUTCDate() + 1);
  } while (day.getUTCDay() === 0 || day.getUTCDay() === 6);
  return `${day.toISOString().slice(0, 10)}T10:00:00+01:00`;
}

describe('GET /routes (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
        DatabaseModule,
        RoutesModule,
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('plans walking and public transport routes', async () => {
    const response = await request(app.getHttpServer())
      .get('/routes')
      .query({ from: FROM, to: TO, time: nextWeekdayMorning(), limit: 5 })
      .expect(200);
    const { routes } = response.body as RoutesResponseDto;

    expect(routes.length).toBeGreaterThan(0);
    expect(routes.length).toBeLessThanOrEqual(5);

    for (let i = 1; i < routes.length; i++) {
      expect(Date.parse(routes[i].endTime)).toBeGreaterThanOrEqual(
        Date.parse(routes[i - 1].endTime),
      );
    }

    const transit = routes
      .flatMap((route) => route.stretches)
      .filter(
        (stretch): stretch is TransitStretchResponseDto =>
          stretch.mode === StretchMode.PUBLIC_TRANSPORT,
      );
    expect(transit.length).toBeGreaterThan(0);

    for (const route of routes) {
      const first = route.stretches[0];
      const last = route.stretches[route.stretches.length - 1];
      expect(first.from.name).toBeNull();
      expect(last.to.name).toBeNull();
      route.stretches.forEach((stretch, index) =>
        expect(stretch.sequence).toBe(index),
      );
    }

    for (const stretch of transit) {
      // The lines and stops are synced, so they resolve to our ids
      expect(stretch.agencyId).toMatch(UUID);
      expect(stretch.routeId).toMatch(UUID);
      expect(stretch.from.stopId).toMatch(UUID);
      expect(stretch.to.stopId).toMatch(UUID);
      // The ids the app sends back to save the route as a favourite
      expect(stretch.otpMode).toMatch(/^[A-Z_]+$/);
      expect(stretch.otpMode).not.toBe('WALK');
      expect(stretch.otpTripId).toMatch(OTP_ID);
      expect(stretch.from.otpStopId).toMatch(OTP_ID);
      expect(stretch.to.otpStopId).toMatch(OTP_ID);
      // GTFS stop_sequence, so the stops in between lie strictly inside
      expect(stretch.toStopSequence).toBeGreaterThan(stretch.fromStopSequence);
      const sequences = stretch.intermediateStops.map((s) => s.stopSequence);
      expect(sequences).toEqual([...sequences].sort((a, b) => a - b));
      for (const sequence of sequences) {
        expect(sequence).toBeGreaterThan(stretch.fromStopSequence);
        expect(sequence).toBeLessThan(stretch.toStopSequence);
      }
      expect(stretch.numStops).toBe(stretch.intermediateStops.length + 1);
    }
  });

  it('adds a door to door car route', async () => {
    const response = await request(app.getHttpServer())
      .get('/routes')
      .query({ from: FROM, to: TO, modes: 'CAR' })
      .expect(200);
    const { routes } = response.body as RoutesResponseDto;

    expect(routes).toHaveLength(1);
    expect(routes[0].stretches).toHaveLength(1);
    expect(routes[0].stretches[0].mode).toBe(StretchMode.CAR);
    expect(routes[0].walkDistanceMeters).toBe(0);
  });

  it('answers an empty list outside the map', async () => {
    const response = await request(app.getHttpServer())
      .get('/routes')
      .query({ from: '-33.45,-70.66', to: TO })
      .expect(200);
    expect(response.body).toEqual({ routes: [] });
  });

  it('answers 400 for a bad query', async () => {
    await request(app.getHttpServer())
      .get('/routes')
      .query({ from: 'nope', to: TO })
      .expect(400);
  });
});
