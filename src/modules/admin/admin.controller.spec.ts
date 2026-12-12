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
import { TRole } from '../../database/enums';
import { AdminIncidentsService } from './admin-incidents.service';
import { AdminReportsService } from './admin-reports.service';
import { AdminUsersService } from './admin-users.service';
import { AdminController } from './admin.controller';

const marta = {
  userId: '6f1c2e3d-0000-4000-8000-000000000001',
  role: TRole.USER,
} as User;
const admin = {
  userId: '6f1c2e3d-0000-4000-8000-000000000002',
  role: TRole.ADMIN,
} as User;
const ID = 'd4e5f6a7-0000-4000-8000-000000000004';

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

describe('AdminController', () => {
  let app: INestApplication<App>;
  const reports = {
    count: jest.fn(),
    findPage: jest.fn(),
    resolve: jest.fn(),
  };
  const users = {
    countPendingAppeals: jest.fn(),
    countBlocked: jest.fn(),
    findPage: jest.fn(),
    block: jest.fn(),
    unblock: jest.fn(),
    findAppeals: jest.fn(),
    resolveAppeal: jest.fn(),
  };
  const incidents = {
    countActive: jest.fn(),
    findPage: jest.fn(),
    close: jest.fn(),
    validate: jest.fn(),
    remove: jest.fn(),
  };
  const tokens = new Map<User, string>();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        AuthenticationModule.forRoot({
          globalGuard: false,
          accessToken: { key: 'test-secret-of-at-least-32-characters' },
          refreshToken: false,
        }),
      ],
      controllers: [AdminController],
      providers: [
        TestJwtAuth,
        { provide: AdminReportsService, useValue: reports },
        { provide: AdminUsersService, useValue: users },
        { provide: AdminIncidentsService, useValue: incidents },
      ],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    // The same pipe as setup-app.ts
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
    for (const user of [marta, admin]) {
      const { accessToken } = await app.get(TokenService).issue(user.userId);
      tokens.set(user, accessToken);
    }
  });

  beforeEach(() => {
    jest.resetAllMocks();
  });

  afterAll(async () => {
    await app?.close();
  });

  const http = () => request(app.getHttpServer());
  const as = (user: User) => ({ Authorization: `Bearer ${tokens.get(user)}` });

  const routes = [
    ['get', '/admin/summary'],
    ['get', '/admin/reports'],
    ['post', '/admin/reports/resolve'],
    ['get', '/admin/users'],
    ['post', `/admin/users/${ID}/block`],
    ['delete', `/admin/users/${ID}/block`],
    ['get', '/admin/appeals'],
    ['post', `/admin/appeals/${ID}/resolve`],
    ['get', '/admin/incidents'],
    ['post', `/admin/incidents/${ID}/close`],
    ['post', `/admin/incidents/${ID}/validation`],
    ['delete', `/admin/incidents/${ID}`],
  ] as const;

  it.each(routes)('%s %s is only for administrators', async (method, path) => {
    await http()[method](path).expect(401);
    await http()[method](path).set(as(marta)).expect(403);
    for (const service of [reports, users, incidents]) {
      for (const handler of Object.values(service)) {
        expect(handler).not.toHaveBeenCalled();
      }
    }
  });

  it('counts what is waiting', async () => {
    reports.count.mockResolvedValue(3);
    users.countPendingAppeals.mockResolvedValue(1);
    users.countBlocked.mockResolvedValue(2);
    incidents.countActive.mockResolvedValue(5);
    await http().get('/admin/summary').set(as(admin)).expect(200, {
      pendingReports: 3,
      pendingAppeals: 1,
      blockedUsers: 2,
      activeIncidents: 5,
    });
  });

  it('lists with the defaults, or with the filters sent', async () => {
    await http().get('/admin/reports').set(as(admin)).expect(200);
    expect(reports.findPage).toHaveBeenCalledWith({
      status: 'PENDING',
      page: 1,
      limit: 20,
    });

    await http()
      .get('/admin/users?search=%20marta%20&blocked=true&page=2&limit=50')
      .set(as(admin))
      .expect(200);
    expect(users.findPage).toHaveBeenCalledWith({
      search: 'marta',
      blocked: true,
      page: 2,
      limit: 50,
    });
  });

  it.each([
    '/admin/reports?status=DONE',
    '/admin/reports?page=0',
    '/admin/users?limit=101',
    '/admin/users?blocked=maybe',
    '/admin/appeals?status=LOST',
    '/admin/incidents?status=DONE',
    '/admin/incidents?validation=MAYBE',
  ])('answers 400 to %s', async (path) => {
    await http().get(path).set(as(admin)).expect(400);
  });

  it('acts as the administrator who calls', async () => {
    const target = { targetType: 'INCIDENT', targetId: ID, decision: 'REMOVE' };
    await http()
      .post('/admin/reports/resolve')
      .set(as(admin))
      .send(target)
      .expect(204);
    expect(reports.resolve).toHaveBeenCalledWith(admin.userId, target);

    users.block.mockResolvedValue({ userId: ID });
    const block = { reason: 'Spam', blockedUntil: '2027-01-01T00:00:00.000Z' };
    await http()
      .post(`/admin/users/${ID}/block`)
      .set(as(admin))
      .send(block)
      .expect(200, { userId: ID });
    expect(users.block).toHaveBeenCalledWith(admin.userId, ID, block);

    await http()
      .post(`/admin/appeals/${ID}/resolve`)
      .set(as(admin))
      .send({ accept: false, resolution: 'No' })
      .expect(204);
    expect(users.resolveAppeal).toHaveBeenCalledWith(admin.userId, ID, {
      accept: false,
      resolution: 'No',
    });

    await http()
      .post(`/admin/incidents/${ID}/validation`)
      .set(as(admin))
      .send({ validation: 'DISMISSED' })
      .expect(204);
    expect(incidents.validate).toHaveBeenCalledWith(admin.userId, ID, {
      validation: 'DISMISSED',
    });

    await http().delete(`/admin/incidents/${ID}`).set(as(admin)).expect(204);
    expect(incidents.remove).toHaveBeenCalledWith(admin.userId, ID);
  });

  it.each([
    ['/admin/reports/resolve', { targetType: 'INCIDENT', targetId: ID }],
    [`/admin/users/${ID}/block`, { blockedUntil: 'tomorrow' }],
    [`/admin/appeals/${ID}/resolve`, { accept: 'yes' }],
    [`/admin/incidents/${ID}/validation`, { validation: 'UNCONFIRMED' }],
    ['/admin/users/42/block', {}],
  ])('answers 400 to an invalid body or id: %s', async (path, body) => {
    await http().post(path).set(as(admin)).send(body).expect(400);
  });
});
