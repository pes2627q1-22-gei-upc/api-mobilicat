import { type INestApplication, ValidationPipe } from '@nestjs/common';
import {
  DocumentBuilder,
  type SchemaObject,
  SwaggerModule,
} from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DepartureAdviceController } from './departure-advice.controller';
import { DepartureAdviceService } from './departure-advice.service';

const VALID = { from: '41.387,2.17', to: '41.4036,2.1744' };

describe('GET /departure-advice', () => {
  let app: INestApplication<App>;
  const find = jest.fn();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [DepartureAdviceController],
      providers: [{ provide: DepartureAdviceService, useValue: { find } }],
    }).compile();
    app = moduleRef.createNestApplication();
    // As in setupApp()
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
  });

  beforeEach(() => {
    find.mockReset().mockResolvedValue({ generatedAt: 'now', departures: [] });
  });

  afterAll(async () => {
    await app?.close();
  });

  const get = (query: Record<string, string>) =>
    request(app.getHttpServer()).get('/departure-advice').query(query);

  it('reads the places and applies the default limit', async () => {
    await get(VALID).expect(200, { generatedAt: 'now', departures: [] });

    expect(find).toHaveBeenCalledWith({
      from: { lat: 41.387, lon: 2.17 },
      to: { lat: 41.4036, lon: 2.1744 },
      limit: 3,
    });
  });

  it.each([
    ['no from', { to: VALID.to }],
    ['no to', { from: VALID.from }],
    ['a malformed place', { ...VALID, from: 'home' }],
    ['a place out of range', { ...VALID, to: '91,2' }],
    ['limit 0', { ...VALID, limit: '0' }],
    ['a limit too big', { ...VALID, limit: '6' }],
  ])('answers 400 with %s', async (_, query) => {
    await get(query as Record<string, string>).expect(400);
    expect(find).not.toHaveBeenCalled();
  });

  it('describes every field, without naming the planner behind it', () => {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().build(),
    );
    const advice = document.components?.schemas
      ?.DepartureAdviceResponseDto as SchemaObject;

    for (const name of ['leaveAt', 'lineShortName', 'stop', 'expectedDelay']) {
      expect(advice.required).toContain(name);
    }
    expect(JSON.stringify(document)).not.toMatch(/OTP|OpenTripPlanner/);
  });
});
