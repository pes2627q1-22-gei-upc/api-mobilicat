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
import { useImageBodyParser } from '../../common/setup-app';
import type { User } from '../../database/entities/user/user.entity';
import { JPEG } from './helpers/image.fixture';
import { MeController } from './me.controller';
import { ReputationService } from './reputation.service';
import { UserAvatarService } from './user-avatar.service';
import { UserDataExportService } from './user-data-export.service';
import { AVATAR_MAX_BYTES } from './users.constants';
import { UsersService } from './users.service';

const marta = {
  userId: '6f1c2e3d-0000-4000-8000-000000000001',
  nickname: 'marta.vila',
  email: 'marta@example.com',
  preferredName: 'Marta',
  bio: 'Vaig en bus a la uni',
  birthDate: '2003-03-12',
  isPremium: false,
  walkingSpeed: 1.4,
  bikingSpeed: 4.5,
  deletedAt: null,
} as User;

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

const reputation = {
  points: 10,
  incidentsPublished: 4,
  usefulVotesReceived: 6,
  notUsefulVotesReceived: 2,
  arrivalReportsValidated: 3,
};

describe('MeController', () => {
  let app: INestApplication<App>;
  let token: string;
  const usersService = { update: jest.fn(), remove: jest.fn() };
  const exportService = { export: jest.fn() };
  const avatarService = { set: jest.fn(), remove: jest.fn() };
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
      controllers: [MeController],
      providers: [
        TestJwtAuth,
        { provide: UsersService, useValue: usersService },
        { provide: UserDataExportService, useValue: exportService },
        { provide: UserAvatarService, useValue: avatarService },
        { provide: ReputationService, useValue: reputationService },
      ],
    }).compile();

    app = moduleRef.createNestApplication({ logger: false });
    // The same pipe as setup-app.ts
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    useImageBodyParser(app);
    await app.init();
    token = (await app.get(TokenService).issue(marta.userId)).accessToken;
  });

  beforeEach(() => {
    jest.resetAllMocks();
    reputationService.find.mockResolvedValue(reputation);
  });

  afterAll(async () => {
    await app?.close();
  });

  const http = () => request(app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${token}` });

  it.each([
    ['get', '/me'],
    ['patch', '/me'],
    ['delete', '/me'],
    ['get', '/me/export-data'],
    ['put', '/me/avatar'],
    ['delete', '/me/avatar'],
  ] as const)('answers 401 to %s %s without a token', async (method, path) => {
    await http()[method](path).expect(401);
    expect(usersService.update).not.toHaveBeenCalled();
    expect(usersService.remove).not.toHaveBeenCalled();
    expect(exportService.export).not.toHaveBeenCalled();
    expect(avatarService.set).not.toHaveBeenCalled();
    expect(avatarService.remove).not.toHaveBeenCalled();
  });

  it('returns the account of the caller, with its reputation', async () => {
    await http().get('/me').set(auth()).expect(200, {
      userId: marta.userId,
      nickname: 'marta.vila',
      email: 'marta@example.com',
      preferredName: 'Marta',
      bio: 'Vaig en bus a la uni',
      birthDate: '2003-03-12',
      isPremium: false,
      walkingSpeed: 1.4,
      bikingSpeed: 4.5,
      reputation,
    });
    expect(reputationService.find).toHaveBeenCalledWith(marta.userId);
  });

  it('updates the account of the caller', async () => {
    const body = {
      preferredName: 'Marta V.',
      bio: 'Tren i bici',
      birthDate: '2003-03-12',
    };
    usersService.update.mockResolvedValue({ userId: marta.userId });

    await http().patch('/me').set(auth()).send(body).expect(200, {
      userId: marta.userId,
      reputation,
    });
    expect(usersService.update).toHaveBeenCalledWith(marta.userId, body);
  });

  it('ignores the fields a user cannot change', async () => {
    usersService.update.mockResolvedValue({ userId: marta.userId });

    await http()
      .patch('/me')
      .set(auth())
      .send({ preferredName: 'Marta', isPremium: true })
      .expect(200);
    expect(usersService.update).toHaveBeenCalledWith(marta.userId, {
      preferredName: 'Marta',
    });
  });

  it('removes the bio and the birth date sent as null', async () => {
    usersService.update.mockResolvedValue({ userId: marta.userId });

    await http()
      .patch('/me')
      .set(auth())
      .send({ bio: null, birthDate: null })
      .expect(200);
    expect(usersService.update).toHaveBeenCalledWith(marta.userId, {
      bio: null,
      birthDate: null,
    });
  });

  it('ignores the travel speeds: they are in /me/preferences', async () => {
    usersService.update.mockResolvedValue({ userId: marta.userId });

    await http()
      .patch('/me')
      .set(auth())
      .send({ walkingSpeed: 1.2, bikingSpeed: 5 })
      .expect(200);
    expect(usersService.update).toHaveBeenCalledWith(marta.userId, {});
  });

  it.each([
    ['an invalid nickname', { nickname: 'marta@vila' }],
    ['a null preferred name', { preferredName: null }],
    ['a bio too long', { bio: 'a'.repeat(161) }],
    ['a birth date that is not a date', { birthDate: '2003-02-30' }],
  ])('answers 400 to %s', async (_, body) => {
    await http().patch('/me').set(auth()).send(body).expect(400);
    expect(usersService.update).not.toHaveBeenCalled();
  });

  it('deletes the account of the caller', async () => {
    await http().delete('/me').set(auth()).expect(204);
    expect(usersService.remove).toHaveBeenCalledWith(marta.userId);
  });

  describe('PUT /me/avatar', () => {
    it('hands the raw image to the service', async () => {
      await http()
        .put('/me/avatar')
        .set(auth())
        .set('Content-Type', 'image/jpeg')
        .send(JPEG)
        .expect(204);
      expect(avatarService.set).toHaveBeenCalledWith(
        marta.userId,
        'image/jpeg',
        JPEG,
      );
    });

    it('answers 413 to an image too large', async () => {
      await http()
        .put('/me/avatar')
        .set(auth())
        .set('Content-Type', 'image/jpeg')
        .send(Buffer.alloc(AVATAR_MAX_BYTES + 1))
        .expect(413);
      expect(avatarService.set).not.toHaveBeenCalled();
    });

    it('leaves another content type to the service, which rejects it', async () => {
      await http()
        .put('/me/avatar')
        .set(auth())
        .send({ image: 'not a file' })
        .expect(204);
      expect(avatarService.set).toHaveBeenCalledWith(
        marta.userId,
        'application/json',
        { image: 'not a file' },
      );
    });
  });

  it('removes the picture of the caller', async () => {
    await http().delete('/me/avatar').set(auth()).expect(204);
    expect(avatarService.remove).toHaveBeenCalledWith(marta.userId);
  });

  it('exports the data of the caller', async () => {
    exportService.export.mockResolvedValue({
      profile: { userId: marta.userId },
    });

    await http()
      .get('/me/export-data')
      .set(auth())
      .expect(200, { profile: { userId: marta.userId } });
    expect(exportService.export).toHaveBeenCalledWith(marta);
  });
});
