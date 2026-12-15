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
import { PNG } from './helpers/image.fixture';
import { ReputationService } from './reputation.service';
import { UserAvatarService } from './user-avatar.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

const marta = {
  userId: '6f1c2e3d-0000-4000-8000-000000000001',
  nickname: 'marta.vila',
} as User;
const PAU = '6f1c2e3d-0000-4000-8000-000000000002';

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

describe('UsersController', () => {
  let app: INestApplication<App>;
  let token: string;
  const service = { findPublic: jest.fn() };
  const avatarService = { find: jest.fn() };
  const reputationService = { find: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        AuthenticationModule.forRoot({
          globalGuard: false,
          accessToken: { key: 'test-secret-of-at-least-32-characters' },
          refreshToken: false,
        }),
      ],
      controllers: [UsersController],
      providers: [
        TestJwtAuth,
        { provide: UsersService, useValue: service },
        { provide: UserAvatarService, useValue: avatarService },
        { provide: ReputationService, useValue: reputationService },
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

  it('answers 401 without a token', async () => {
    await http().get(`/users/${PAU}`).expect(401);
    expect(service.findPublic).not.toHaveBeenCalled();
  });

  it('returns the public profile of a user', async () => {
    const pau = {
      userId: PAU,
      nickname: 'pau',
      preferredName: 'Pau',
      bio: 'Sempre en bici',
      birthDate: '2002-05-01',
    };
    const reputation = {
      points: 12,
      incidentsPublished: 3,
      usefulVotesReceived: 6,
      notUsefulVotesReceived: 0,
      arrivalReportsValidated: 0,
    };
    service.findPublic.mockResolvedValue(pau);
    reputationService.find.mockResolvedValue(reputation);

    await http()
      .get(`/users/${PAU}`)
      .set(auth())
      .expect(200, { ...pau, reputation });
    expect(service.findPublic).toHaveBeenCalledWith(PAU);
    expect(reputationService.find).toHaveBeenCalledWith(PAU);
  });

  it('lowercases the user id', async () => {
    service.findPublic.mockResolvedValue({ userId: PAU });

    await http().get(`/users/${PAU.toUpperCase()}`).set(auth()).expect(200);
    expect(service.findPublic).toHaveBeenCalledWith(PAU);
  });

  it('answers 400 to an id that is not a UUID', async () => {
    await http().get('/users/me').set(auth()).expect(400);
    expect(service.findPublic).not.toHaveBeenCalled();
  });

  it('answers 404 to an unknown user', async () => {
    service.findPublic.mockRejectedValue(new NotFoundException());

    await http().get(`/users/${PAU}`).set(auth()).expect(404);
  });

  describe('GET /users/:userId/avatar', () => {
    it('answers 401 without a token', async () => {
      await http().get(`/users/${PAU}/avatar`).expect(401);
      expect(avatarService.find).not.toHaveBeenCalled();
    });

    it('returns the picture with its type', async () => {
      avatarService.find.mockResolvedValue({
        userId: PAU,
        contentType: 'image/png',
        image: PNG,
      });

      const response = await http()
        .get(`/users/${PAU.toUpperCase()}/avatar`)
        .set(auth())
        .buffer(true)
        .parse((res, done) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => done(null, Buffer.concat(chunks)));
        })
        .expect(200)
        .expect('Content-Type', 'image/png')
        .expect('Cache-Control', 'private, no-cache');
      expect(response.body).toEqual(PNG);
      expect(avatarService.find).toHaveBeenCalledWith(PAU);
    });

    it('answers 404 to a user without a picture', async () => {
      avatarService.find.mockResolvedValue(null);

      await http().get(`/users/${PAU}/avatar`).set(auth()).expect(404);
    });

    it('answers 400 to an id that is not a UUID', async () => {
      await http().get('/users/me/avatar').set(auth()).expect(400);
      expect(avatarService.find).not.toHaveBeenCalled();
    });
  });
});
