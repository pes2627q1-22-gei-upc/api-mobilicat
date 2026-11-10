import {
  AuthenticationModule,
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
  TokenService,
} from '@nestjs/authentication';
import {
  Controller,
  Get,
  type INestApplication,
  Injectable,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import type { User } from '../../../database/entities/user/user.entity';
import { AuthUser } from './auth-user.decorator';
import { Auth } from './auth.decorator';

const marta = {
  userId: '6f1c2e3d-0000-4000-8000-000000000001',
  nickname: 'marta.vila',
  email: 'marta@example.com',
  preferredName: 'Marta',
  isPremium: false,
  walkingSpeed: 1.4,
  bikingSpeed: 4.5,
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

@Controller()
class ExampleController {
  @Get('whole')
  @Auth()
  whole(@AuthUser() user: User) {
    return user;
  }

  @Get('one')
  @Auth()
  one(@AuthUser('email') email: string) {
    return { email };
  }

  @Get('some')
  @Auth()
  some(@AuthUser('nickname', 'isPremium') user: Partial<User>) {
    return user;
  }

  @Get('optional')
  @Auth({ optional: true })
  optional(@AuthUser('nickname') nickname: string | null) {
    return { nickname };
  }

  @Get('public')
  publicRoute() {
    return { ok: true };
  }

  // @AuthUser() without @Auth(): a programming error
  @Get('misused')
  misused(@AuthUser() user: User) {
    return user;
  }
}

describe('Auth and AuthUser', () => {
  let app: INestApplication<App>;
  let token: string;
  let unknownUserToken: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        AuthenticationModule.forRoot({
          globalGuard: false,
          accessToken: { key: 'test-secret-of-at-least-32-characters' },
          refreshToken: false,
        }),
      ],
      controllers: [ExampleController],
      providers: [TestJwtAuth],
    }).compile();

    app = moduleRef.createNestApplication({ logger: false });
    await app.init();

    const tokens = app.get(TokenService);
    token = (await tokens.issue(marta.userId)).accessToken;
    unknownUserToken = (await tokens.issue('someone-else')).accessToken;
  });

  afterAll(async () => {
    await app?.close();
  });

  const get = (path: string, accessToken?: string) => {
    const call = request(app.getHttpServer()).get(path);
    return accessToken
      ? call.set('Authorization', `Bearer ${accessToken}`)
      : call;
  };

  describe('@Auth()', () => {
    it('answers 401 without a token', async () => {
      const response = await get('/whole').expect(401);

      expect(response.body).toMatchObject({
        errorCode: 'missing_credentials',
      });
      expect(response.headers['www-authenticate']).toMatch(/^Bearer/);
    });

    it('answers 401 for a malformed token', async () => {
      await get('/whole', 'not-a-jwt').expect(401);
    });

    it('answers 401 for a token whose user no longer exists', async () => {
      await get('/whole', unknownUserToken).expect(401);
    });

    it('lets anonymous callers through when optional', async () => {
      await get('/optional').expect(200, { nickname: null });
    });

    it('still verifies the token when optional', async () => {
      await get('/optional', 'not-a-jwt').expect(401);
      await get('/optional', token).expect(200, { nickname: 'marta.vila' });
    });

    it('leaves routes without it public', async () => {
      await get('/public').expect(200, { ok: true });
    });
  });

  describe('@AuthUser()', () => {
    it('returns the whole user without keys', async () => {
      await get('/whole', token).expect(200, marta);
    });

    it('returns the attribute with one key', async () => {
      await get('/one', token).expect(200, { email: 'marta@example.com' });
    });

    it('returns only those attributes with several keys', async () => {
      await get('/some', token).expect(200, {
        nickname: 'marta.vila',
        isPremium: false,
      });
    });

    it('fails on a route without @Auth()', async () => {
      await get('/misused', token).expect(500);
    });
  });
});
