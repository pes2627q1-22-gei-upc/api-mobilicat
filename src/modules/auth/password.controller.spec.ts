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
import { ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import type { App } from 'supertest/types';
import type { User } from '../../database/entities/user/user.entity';
import { AuthService } from './auth.service';
import { FORGOT_PASSWORD_THROTTLE } from './forgot-password.throttle';
import { PasswordController } from './password.controller';
import { PasswordResetService } from './password-reset.service';

const userId = '6f1c2e3d-0000-4000-8000-000000000001';

// Same verification as JwtAuthProvider, with the user in memory
@Injectable()
class TestJwtAuth extends JwtBearerProvider<User> {
  constructor(registry: AuthenticationRegistry) {
    super();
    registry.registerProvider(this);
  }

  protected validate({ sub }: JwtClaims): User | null {
    return sub === userId ? ({ userId } as User) : null;
  }
}

describe('PasswordController', () => {
  let app: INestApplication<App>;
  const authService = { createPassword: jest.fn() };
  const resetService = { request: jest.fn(), reset: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    // A new app per test, so each one starts with no request counted
    const moduleRef = await Test.createTestingModule({
      imports: [
        AuthenticationModule.forRoot({
          globalGuard: false,
          accessToken: { key: 'test-secret-of-at-least-32-characters' },
          refreshToken: false,
        }),
        ThrottlerModule.forRoot(FORGOT_PASSWORD_THROTTLE),
      ],
      controllers: [PasswordController],
      providers: [
        TestJwtAuth,
        { provide: AuthService, useValue: authService },
        { provide: PasswordResetService, useValue: resetService },
      ],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    // The same pipe as setup-app.ts
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app?.close();
  });

  const post = (path: string, body: object) =>
    request(app.getHttpServer()).post(`/auth/password${path}`).send(body);

  describe('POST /auth/password', () => {
    it('creates the password of the user who asks', async () => {
      const { accessToken } = await app.get(TokenService).issue(userId);

      await post('', { password: 'a new password' })
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(204);

      expect(authService.createPassword).toHaveBeenCalledWith(
        userId,
        'a new password',
      );
    });

    it('answers 401 without a token', async () => {
      await post('', { password: 'a new password' }).expect(401);
      expect(authService.createPassword).not.toHaveBeenCalled();
    });
  });

  describe('POST /auth/password/forgot', () => {
    it('takes the email in lowercase and the language', async () => {
      await post('/forgot', {
        email: ' Marta@Example.com',
        language: 'es',
      }).expect(204);

      expect(resetService.request).toHaveBeenCalledWith({
        email: 'marta@example.com',
        language: 'es',
      });
    });

    it.each([{}, { email: 'marta' }, { email: 'm@e.com', language: 'fr' }])(
      'answers 400 to %j',
      async (body) => {
        await post('/forgot', body).expect(400);
        expect(resetService.request).not.toHaveBeenCalled();
      },
    );

    it('takes one request a minute per email, however it is written', async () => {
      await post('/forgot', { email: 'marta@example.com' }).expect(204);
      await post('/forgot', { email: 'MARTA@example.com ' }).expect(429);
      await post('/forgot', { email: 'pau@example.com' }).expect(204);

      expect(resetService.request).toHaveBeenCalledTimes(2);
    });
  });

  describe('POST /auth/password/reset', () => {
    it('sets the password with the token', async () => {
      const body = { token: 'abc', password: 'a new password' };

      await post('/reset', body).expect(204);
      // The limit is only for /forgot
      await post('/reset', body).expect(204);

      expect(resetService.reset).toHaveBeenCalledWith(body);
    });

    it('answers 400 to a short password', async () => {
      await post('/reset', { token: 'abc', password: 'short' }).expect(400);
      expect(resetService.reset).not.toHaveBeenCalled();
    });
  });
});
