import {
  AuthenticationModule,
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
  TokenService,
} from '@nestjs/authentication';
import {
  type INestApplication,
  Injectable,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import type { User } from '../../database/entities/user/user.entity';
import { TOccupancyLevel } from '../../database/enums';
import { AccountBlockedException } from '../moderation/account-blocked.exception';
import { BlocksService } from '../moderation/blocks.service';
import { OccupancySource } from './enums/occupancy-source.enum';
import { OccupancyController } from './occupancy.controller';
import { OccupancyService } from './occupancy.service';

const marta = { userId: '6f1c2e3d-0000-4000-8000-000000000001' } as User;

// Same verification as JwtAuthProvider, with the user in memory
@Injectable()
class TestJwtAuth extends JwtBearerProvider<User> {
  constructor(registry: AuthenticationRegistry) {
    super();
    registry.registerProvider(this);
  }

  protected validate({ sub }: JwtClaims): User | null {
    return sub === marta.userId ? marta : null;
  }
}

describe('OccupancyController', () => {
  let app: INestApplication<App>;
  let token: string;
  const occupancy = { report: jest.fn() };
  const blocks = { assertNotBlocked: jest.fn() };

  // As the app sends it: every key, with null for the missing ones
  const body = {
    agencyId: '7d1f8a52-3c4e-4b8e-9a51-0f6f2c1d9e01',
    routeId: '8d2b1c3a-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
    journeyId: 'VDF8MjAyNi0xMi0xMw',
    vehicleId: null,
    stopId: null,
    level: 'FULL',
  };
  const estimate = {
    level: TOccupancyLevel.FULL,
    source: OccupancySource.USERS,
    reportCount: 4,
    updatedAt: new Date('2026-12-13T09:00:00Z'),
  };

  const post = (payload: object) =>
    request(app.getHttpServer())
      .post('/occupancy-reports')
      .auth(token, { type: 'bearer' })
      .send(payload);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        AuthenticationModule.forRoot({
          globalGuard: false,
          accessToken: { key: 'test-secret-of-at-least-32-characters' },
          refreshToken: false,
        }),
      ],
      controllers: [OccupancyController],
      providers: [
        TestJwtAuth,
        { provide: OccupancyService, useValue: occupancy },
        { provide: BlocksService, useValue: blocks },
      ],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    // The same pipe as setup-app.ts
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
    token = (await app.get(TokenService).issue(marta.userId)).accessToken;
  });

  beforeEach(() => {
    jest.resetAllMocks();
    occupancy.report.mockResolvedValue(estimate);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('reports as the signed-in user and returns the estimate', async () => {
    const response = await post(body).expect(201);

    expect(occupancy.report).toHaveBeenCalledWith(marta.userId, body);
    expect(response.body).toEqual({
      level: 'FULL',
      source: 'USERS',
      reportCount: 4,
      updatedAt: '2026-12-13T09:00:00.000Z',
    });
  });

  it('400 for an invalid body', async () => {
    await post({ ...body, level: 'CROWDED' }).expect(400);
    expect(occupancy.report).not.toHaveBeenCalled();
  });

  it('401 without a token', async () => {
    await request(app.getHttpServer())
      .post('/occupancy-reports')
      .send(body)
      .expect(401);
    expect(occupancy.report).not.toHaveBeenCalled();
  });

  it('403 for a blocked account', async () => {
    blocks.assertNotBlocked.mockRejectedValue(
      new AccountBlockedException({
        reason: null,
        blockedAt: new Date(),
        blockedUntil: null,
      }),
    );
    const response = await post(body).expect(403);
    expect(response.body).toMatchObject({ errorCode: 'account_blocked' });
    expect(occupancy.report).not.toHaveBeenCalled();
  });

  it('keeps the message of a 404, which the app reads', async () => {
    occupancy.report.mockRejectedValue(
      new NotFoundException('Journey j-1 not found'),
    );
    const response = await post(body).expect(404);
    expect(response.body).toMatchObject({ message: 'Journey j-1 not found' });
  });
});
