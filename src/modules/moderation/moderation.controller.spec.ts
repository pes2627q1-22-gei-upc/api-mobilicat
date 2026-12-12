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
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import type { User } from '../../database/entities/user/user.entity';
import { AccountBlockedException } from './account-blocked.exception';
import { BlocksService } from './blocks.service';
import { ModerationController } from './moderation.controller';
import { ReportsService } from './reports.service';

const marta = { userId: '6f1c2e3d-0000-4000-8000-000000000001' } as User;
const MESSAGE = 'd4e5f6a7-0000-4000-8000-000000000004';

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

describe('ModerationController', () => {
  let app: INestApplication<App>;
  let token: string;
  const reports = { create: jest.fn() };
  const blocks = {
    assertNotBlocked: jest.fn(),
    status: jest.fn(),
    appeal: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        AuthenticationModule.forRoot({
          globalGuard: false,
          accessToken: { key: 'test-secret-of-at-least-32-characters' },
          refreshToken: false,
        }),
      ],
      controllers: [ModerationController],
      providers: [
        TestJwtAuth,
        { provide: ReportsService, useValue: reports },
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
  });

  afterAll(async () => {
    await app?.close();
  });

  const http = () => request(app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${token}` });
  const body = {
    targetType: 'CHAT_MESSAGE',
    targetId: MESSAGE,
    reason: 'SPAM',
  };

  it.each([
    ['post', '/reports'],
    ['get', '/me/moderation'],
    ['post', '/me/block-appeal'],
  ] as const)('answers 401 to %s %s without a token', async (method, path) => {
    await http()[method](path).expect(401);
  });

  it('reports a content as the caller', async () => {
    reports.create.mockResolvedValue({ reportId: 'r1' });
    await http()
      .post('/reports')
      .set(auth())
      .send({ ...body, comment: '  Fa  spam ' })
      .expect(201, { reportId: 'r1' });
    expect(reports.create).toHaveBeenCalledWith(marta.userId, {
      ...body,
      comment: 'Fa spam',
    });
  });

  it.each([
    ['target type', { targetType: 'USER' }],
    ['target id', { targetId: '42' }],
    ['reason', { reason: 'BORING' }],
    ['comment', { comment: 'x'.repeat(501) }],
  ])('answers 400 to an invalid %s', async (_, change) => {
    await http()
      .post('/reports')
      .set(auth())
      .send({ ...body, ...change })
      .expect(400);
    expect(reports.create).not.toHaveBeenCalled();
  });

  it('a blocked account cannot report, but it can appeal', async () => {
    blocks.assertNotBlocked.mockRejectedValue(
      new AccountBlockedException({
        reason: null,
        blockedAt: new Date(),
        blockedUntil: null,
      }),
    );
    blocks.status.mockResolvedValue({ restriction: null, blockAppeal: null });
    blocks.appeal.mockResolvedValue({ appealId: 'a1' });

    const { body: error } = await http()
      .post('/reports')
      .set(auth())
      .send(body)
      .expect(403);
    expect(error).toMatchObject({ errorCode: 'account_blocked' });

    await http().get('/me/moderation').set(auth()).expect(200);
    await http()
      .post('/me/block-appeal')
      .set(auth())
      .send({ message: 'Ha estat un malentès' })
      .expect(201);
    expect(blocks.appeal).toHaveBeenCalledWith(
      marta.userId,
      'Ha estat un malentès',
    );
  });

  it('answers 400 to an appeal that is too short', async () => {
    await http()
      .post('/me/block-appeal')
      .set(auth())
      .send({ message: 'Hola' })
      .expect(400);
    expect(blocks.appeal).not.toHaveBeenCalled();
  });
});
