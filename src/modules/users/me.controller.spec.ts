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
import { MeController } from './me.controller';
import { UserDataExportService } from './user-data-export.service';
import { UsersService } from './users.service';

const marta = {
  userId: '6f1c2e3d-0000-4000-8000-000000000001',
  nickname: 'marta.vila',
  email: 'marta@example.com',
  preferredName: 'Marta',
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

describe('MeController', () => {
  let app: INestApplication<App>;
  let token: string;
  const usersService = { update: jest.fn(), remove: jest.fn() };
  const exportService = { export: jest.fn() };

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

  it.each([
    ['get', '/me'],
    ['patch', '/me'],
    ['delete', '/me'],
    ['get', '/me/export-data'],
  ] as const)('answers 401 to %s %s without a token', async (method, path) => {
    await http()[method](path).expect(401);
    expect(usersService.update).not.toHaveBeenCalled();
    expect(usersService.remove).not.toHaveBeenCalled();
    expect(exportService.export).not.toHaveBeenCalled();
  });

  it('returns the account of the caller', async () => {
    await http().get('/me').set(auth()).expect(200, {
      userId: marta.userId,
      nickname: 'marta.vila',
      email: 'marta@example.com',
      preferredName: 'Marta',
      isPremium: false,
      walkingSpeed: 1.4,
      bikingSpeed: 4.5,
    });
  });

  it('updates the account of the caller', async () => {
    const body = { preferredName: 'Marta V.', bikingSpeed: 5 };
    usersService.update.mockResolvedValue({ userId: marta.userId });

    await http().patch('/me').set(auth()).send(body).expect(200);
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

  it.each([
    ['an invalid nickname', { nickname: 'marta@vila' }],
    ['a null preferred name', { preferredName: null }],
    ['a zero walking speed', { walkingSpeed: 0 }],
  ])('answers 400 to %s', async (_, body) => {
    await http().patch('/me').set(auth()).send(body).expect(400);
    expect(usersService.update).not.toHaveBeenCalled();
  });

  it('deletes the account of the caller', async () => {
    await http().delete('/me').set(auth()).expect(204);
    expect(usersService.remove).toHaveBeenCalledWith(marta.userId);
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
