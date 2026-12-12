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
import { TRole } from '../../../database/enums';
import { AuthRoles } from './auth-roles.decorator';
import { AuthUser } from './auth-user.decorator';

const marta = {
  userId: '6f1c2e3d-0000-4000-8000-000000000001',
  role: TRole.USER,
} as User;
const admin = {
  userId: '6f1c2e3d-0000-4000-8000-000000000002',
  role: TRole.ADMIN,
} as User;

// Same verification as JwtAuthProvider, with the users in memory
@Injectable()
class TestJwtAuth extends JwtBearerProvider<User> {
  constructor(registry: AuthenticationRegistry) {
    super();
    registry.registerProvider(this);
  }

  protected validate({ sub }: JwtClaims): User | null {
    return [marta, admin].find((user) => user.userId === sub) ?? null;
  }
}

@Controller('admin')
@AuthRoles(TRole.ADMIN)
class AdminExampleController {
  @Get()
  get(@AuthUser('userId') userId: string) {
    return { userId };
  }

  @Get('everyone')
  @AuthRoles(TRole.USER, TRole.ADMIN)
  everyone() {
    return { ok: true };
  }
}

describe('AuthRoles', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        AuthenticationModule.forRoot({
          globalGuard: false,
          accessToken: { key: 'test-secret-of-at-least-32-characters' },
          refreshToken: false,
        }),
      ],
      controllers: [AdminExampleController],
      providers: [TestJwtAuth],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
  });

  afterEach(() => {
    admin.role = TRole.ADMIN;
  });

  afterAll(async () => {
    await app?.close();
  });

  const get = async (path: string, user: User) => {
    const { accessToken } = await app.get(TokenService).issue(user.userId);
    return request(app.getHttpServer())
      .get(path)
      .set({ Authorization: `Bearer ${accessToken}` });
  };

  it('lets an admin in', async () => {
    const response = await get('/admin', admin);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ userId: admin.userId });
  });

  it('answers 403 to a user without the role', async () => {
    expect((await get('/admin', marta)).status).toBe(403);
  });

  it('answers 401 without a token, or with an invalid one', async () => {
    await request(app.getHttpServer()).get('/admin').expect(401);
    await request(app.getHttpServer())
      .get('/admin')
      .set({ Authorization: 'Bearer nope' })
      .expect(401);
  });

  it('stops letting in as soon as the role is taken away', async () => {
    admin.role = TRole.USER;
    expect((await get('/admin', admin)).status).toBe(403);
  });

  it('a route can accept other roles than its controller', async () => {
    expect((await get('/admin/everyone', marta)).status).toBe(200);
  });
});
