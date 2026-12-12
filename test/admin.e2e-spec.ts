import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource, In } from 'typeorm';
import { setupApp } from '../src/common/setup-app';
import { validateEnv } from '../src/config/env.validation';
import { DatabaseModule } from '../src/database/database.module';
import { ChatMessage } from '../src/database/entities/community/chat-message.entity';
import { Incident } from '../src/database/entities/community/incident.entity';
import { UserBlock } from '../src/database/entities/community/user-block.entity';
import { Agency } from '../src/database/entities/gtfs/agency.entity';
import { Route } from '../src/database/entities/gtfs/route.entity';
import { User } from '../src/database/entities/user/user.entity';
import { TDataSource, TIncident, TRole, TRoute } from '../src/database/enums';
import { AdminModule } from '../src/modules/admin/admin.module';
import type {
  AdminAppealsPageDto,
  AdminIncidentsPageDto,
  AdminReportsPageDto,
  AdminSummaryResponseDto,
  AdminUserDto,
  AdminUsersPageDto,
} from '../src/modules/admin/dto/admin-responses.dto';
import { AuthModule } from '../src/modules/auth/auth.module';
import type { AuthResponseDto } from '../src/modules/auth/dto/auth-response.dto';
import { IncidentsModule } from '../src/modules/incidents/incidents.module';
import type { ModerationStatusResponseDto } from '../src/modules/moderation/dto/moderation-status-response.dto';
import { setUserRole } from '../src/scripts/set-user-role';

// Runs the Nest modules in-process against the PostGIS database configured by
// DATABASE_* or .env, with its migrations applied. Only the uniquely
// identified fixtures below are cleaned up, and only they are checked: the
// database can have other reports and users.
describe('admin (e2e)', () => {
  const agencyId = randomUUID();
  const routeId = randomUUID();
  const tag = agencyId.slice(0, 18).replaceAll('-', '');
  const email = (label: string) => `admin-${agencyId}-${label}@example.com`;
  const labels = ['admin', 'marta', 'jordi', 'anna'] as const;

  let app: INestApplication<App>;
  let moduleRef: TestingModule | undefined;
  let db: DataSource | undefined;
  let socketUrl: string;
  let admin: AuthResponseDto;
  let marta: AuthResponseDto;
  let jordi: AuthResponseDto;
  let anna: AuthResponseDto;
  const sockets: Socket[] = [];

  const http = () => request(app.getHttpServer());
  const as = ({ accessToken }: AuthResponseDto) => ({
    Authorization: `Bearer ${accessToken}`,
  });

  const get = async <T>(path: string, account = admin): Promise<T> =>
    (await http().get(path).set(as(account)).expect(200)).body as T;

  const writeMessage = async (author: AuthResponseDto, content: string) => {
    const { messageId } = await db!
      .getRepository(ChatMessage)
      .save({ userId: author.user.userId, routeId, content });
    return messageId;
  };

  const writeIncident = async (author: AuthResponseDto) => {
    const response = await http()
      .post('/incidents')
      .set(as(author))
      .send({ type: 'DELAY', description: `Retard ${tag}`, routeId })
      .expect(201);
    return (response.body as { incidentId: string }).incidentId;
  };

  const report = (
    reporter: AuthResponseDto,
    targetType: string,
    targetId: string,
    reason = 'SPAM',
  ) =>
    http()
      .post('/reports')
      .set(as(reporter))
      .send({ targetType, targetId, reason });

  const findReport = async (targetId: string, status = 'PENDING') =>
    (
      await get<AdminReportsPageDto>(
        `/admin/reports?status=${status}&limit=100`,
      )
    ).items.find((item) => item.targetId === targetId);

  const resolve = (targetType: string, targetId: string, decision: string) =>
    http()
      .post('/admin/reports/resolve')
      .set(as(admin))
      .send({ targetType, targetId, decision });

  const block = (account: AuthResponseDto, body: object = {}) =>
    http()
      .post(`/admin/users/${account.user.userId}/block`)
      .set(as(admin))
      .send(body);

  const unblock = (account: AuthResponseDto) =>
    http().delete(`/admin/users/${account.user.userId}/block`).set(as(admin));

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
        DatabaseModule,
        AuthModule,
        IncidentsModule,
        AdminModule,
      ],
    }).compile();
    db = moduleRef.get<DataSource>(DataSource);
    app = moduleRef.createNestApplication();
    setupApp(app);
    // Listening, for the socket
    await app.listen(0, '127.0.0.1');
    const { port } = (app.getHttpServer() as Server).address() as AddressInfo;
    socketUrl = `http://127.0.0.1:${port}/chat`;

    await db.getRepository(Agency).insert({
      agencyId,
      agencyName: 'Admin E2E',
      agencyUrl: 'https://example.com',
      agencyTimezone: 'Europe/Madrid',
    });
    await db.getRepository(Route).insert({
      agencyId,
      routeId,
      sourceId: 'V15',
      routeShortName: 'V15',
      routeLongName: 'Barceloneta - Ronda de Dalt',
      routeType: TRoute.BUS,
      routeColor: 0xff0000ff,
      routeTextColor: 0xffffffff,
      routeDesc: null,
    });

    const register = async (label: string) =>
      (
        await http()
          .post('/auth/register')
          .send({
            nickname: `e2e_${tag}_${label}`,
            email: email(label),
            password: randomUUID(),
          })
          .expect(201)
      ).body as AuthResponseDto;
    [admin, marta, jordi, anna] = await Promise.all(labels.map(register));
  });

  afterEach(async () => {
    for (const socket of sockets.splice(0)) {
      socket.disconnect();
    }
    await db!
      .getRepository(UserBlock)
      .delete({ userId: In([marta, jordi, anna].map((a) => a.user.userId)) });
  });

  afterAll(async () => {
    try {
      if (db?.isInitialized) {
        try {
          // Their reports, blocks and messages go with them
          await db.getRepository(User).delete({ email: In(labels.map(email)) });
        } finally {
          await db.getRepository(Agency).delete({ agencyId });
        }
      }
    } finally {
      if (app) await app.close();
      else await moduleRef?.close();
    }
  });

  it('opens to an account only once it has the role', async () => {
    expect(admin.user.role).toBe(TRole.USER);
    await http().get('/admin/summary').set(as(admin)).expect(403);

    await setUserRole(db!, email('admin'), TRole.ADMIN);

    // With the same token
    const summary = await get<AdminSummaryResponseDto>('/admin/summary');
    expect(Object.values(summary)).toEqual(
      Array.from({ length: 4 }, () => expect.any(Number) as number),
    );
    await http().get('/admin/summary').set(as(marta)).expect(403);
  });

  describe('reports', () => {
    it('groups the reports of a message and removes it from the open chats', async () => {
      const messageId = await writeMessage(jordi, 'Compra seguidors');
      const before = await get<AdminSummaryResponseDto>('/admin/summary');
      await report(marta, 'CHAT_MESSAGE', messageId).expect(201);
      await report(anna, 'CHAT_MESSAGE', messageId, 'OFFENSIVE').expect(201);
      // Once per user, and never your own
      await report(anna, 'CHAT_MESSAGE', messageId).expect(409);
      await report(jordi, 'CHAT_MESSAGE', messageId).expect(403);

      const after = await get<AdminSummaryResponseDto>('/admin/summary');
      expect(after.pendingReports).toBe(before.pendingReports + 1);
      const item = await findReport(messageId);
      expect(item).toMatchObject({
        content: 'Compra seguidors',
        exists: true,
        line: 'V15',
        status: 'PENDING',
        author: { userId: jordi.user.userId, role: 'USER', blocked: false },
        resolvedBy: null,
      });
      expect(item!.reports.map((r) => [r.reporter, r.reason])).toEqual([
        [anna.user.nickname, 'OFFENSIVE'],
        [marta.user.nickname, 'SPAM'],
      ]);

      const socket = io(socketUrl, {
        transports: ['websocket'],
        forceNew: true,
        reconnection: false,
      });
      sockets.push(socket);
      await socket.timeout(5000).emitWithAck('room:join', { routeId });
      const deleted = new Promise((done) => {
        socket.once('message:deleted', done);
      });

      await resolve('CHAT_MESSAGE', messageId, 'REMOVE').expect(204);

      await expect(deleted).resolves.toEqual({ messageId, routeId });
      expect(
        await db!.getRepository(ChatMessage).findOneBy({ messageId }),
      ).toBeNull();
      expect(await findReport(messageId)).toBeUndefined();
      const resolved = await findReport(messageId, 'RESOLVED');
      expect(resolved).toMatchObject({
        exists: false,
        resolvedBy: admin.user.nickname,
      });
      expect(resolved!.reports).toHaveLength(2);
      // Already decided
      await resolve('CHAT_MESSAGE', messageId, 'KEEP').expect(404);

      const { items } = await get<AdminUsersPageDto>(
        `/admin/users?search=${jordi.user.nickname}`,
      );
      expect(items).toHaveLength(1);
      expect(items[0].removedContents).toBe(1);
    });

    it('keeps the content of the reports it dismisses', async () => {
      const incidentId = await writeIncident(jordi);
      await report(marta, 'INCIDENT', incidentId).expect(201);
      await resolve('INCIDENT', incidentId, 'KEEP').expect(204);

      await http().get(`/incidents/${incidentId}`).expect(200);
      expect(await findReport(incidentId, 'DISMISSED')).toMatchObject({
        exists: true,
        content: `Retard ${tag}`,
      });
    });

    it('removes a reported incident, keeping what it said', async () => {
      const incidentId = await writeIncident(jordi);
      await report(marta, 'INCIDENT', incidentId).expect(201);
      await resolve('INCIDENT', incidentId, 'REMOVE').expect(204);

      await http().get(`/incidents/${incidentId}`).expect(404);
      expect(await findReport(incidentId, 'RESOLVED')).toMatchObject({
        exists: false,
        content: `Retard ${tag}`,
      });
    });

    it('still shows what its author deleted before the review', async () => {
      const messageId = await writeMessage(jordi, 'Ja no hi soc');
      await report(marta, 'CHAT_MESSAGE', messageId).expect(201);
      await db!.getRepository(ChatMessage).softDelete({ messageId });

      expect(await findReport(messageId)).toMatchObject({
        exists: false,
        content: 'Ja no hi soc',
      });
      await resolve('CHAT_MESSAGE', messageId, 'REMOVE').expect(204);
    });
  });

  describe('users', () => {
    it('blocks an account, which can no longer publish', async () => {
      const blocked = (
        await block(jordi, { reason: 'Spam al xat' }).expect(200)
      ).body as AdminUserDto;
      expect(blocked.restriction).toMatchObject({
        reason: 'Spam al xat',
        blockedUntil: null,
      });
      await block(jordi).expect(409);

      const refused = await http()
        .post('/incidents')
        .set(as(jordi))
        .send({ type: 'DELAY', description: 'Retard', routeId })
        .expect(403);
      expect(refused.body).toMatchObject({
        errorCode: 'account_blocked',
        restriction: { reason: 'Spam al xat' },
      });

      const socket = io(socketUrl, {
        transports: ['websocket'],
        auth: { token: jordi.accessToken },
        forceNew: true,
        reconnection: false,
      });
      sockets.push(socket);
      await socket.timeout(5000).emitWithAck('room:join', { routeId });
      await expect(
        socket
          .timeout(5000)
          .emitWithAck('message:send', { routeId, content: 'Hola' }),
      ).resolves.toMatchObject({
        ok: false,
        error: { statusCode: 403, errorCode: 'account_blocked' },
      });

      // The rest works the same
      await http().get('/incidents').set(as(jordi)).expect(200);

      const { items } = await get<AdminUsersPageDto>(
        `/admin/users?search=${tag}&blocked=true`,
      );
      expect(items.map((user) => user.userId)).toEqual([jordi.user.userId]);

      const unblocked = (await unblock(jordi).expect(200)).body as AdminUserDto;
      expect(unblocked.restriction).toBeNull();
      await unblock(jordi).expect(409);
      await writeIncident(jordi);
    });

    it('a block with an end stops by itself, and can be repeated', async () => {
      const until = new Date(Date.now() + 1500);
      await block(jordi, { blockedUntil: until.toISOString() }).expect(200);
      expect(
        (await get<ModerationStatusResponseDto>('/me/moderation', jordi))
          .restriction,
      ).toMatchObject({ blockedUntil: until.toISOString() });

      await new Promise((done) => setTimeout(done, 1600));
      await expect(get('/me/moderation', jordi)).resolves.toEqual({
        restriction: null,
        blockAppeal: null,
      });
      await writeIncident(jordi);
      await block(jordi).expect(200);
    });

    it('refuses to block an administrator, or until the past', async () => {
      await block(admin).expect(403);
      await block(jordi, { blockedUntil: '2020-01-01T00:00:00Z' }).expect(400);
      await http()
        .post(`/admin/users/${randomUUID()}/block`)
        .set(as(admin))
        .send({})
        .expect(404);
    });

    it('searches literally: % is not a wildcard', async () => {
      const { total } = await get<AdminUsersPageDto>('/admin/users?search=%25');
      expect(total).toBe(0);
    });

    it('pages the accounts without repeats', async () => {
      const path = `/admin/users?search=${tag}&limit=3`;
      const first = await get<AdminUsersPageDto>(path);
      const second = await get<AdminUsersPageDto>(`${path}&page=2`);
      expect(first.total).toBe(4);
      expect([first.items.length, second.items.length]).toEqual([3, 1]);
      expect(
        new Set([...first.items, ...second.items].map((user) => user.userId))
          .size,
      ).toBe(4);
    });
  });

  describe('appeals', () => {
    const appeal = (account: AuthResponseDto, message: string) =>
      http().post('/me/block-appeal').set(as(account)).send({ message });
    const findAppeal = async (account: AuthResponseDto) =>
      (await get<AdminAppealsPageDto>('/admin/appeals?limit=100')).items.find(
        (item) => item.user.userId === account.user.userId,
      );
    const answer = (appealId: string, body: object) =>
      http()
        .post(`/admin/appeals/${appealId}/resolve`)
        .set(as(admin))
        .send(body);

    it('refuses one, and accepts the next, which unblocks', async () => {
      await appeal(anna, 'No estic bloquejada').expect(409);
      await block(anna, { reason: 'Insults' }).expect(200);
      await appeal(anna, 'Va ser un malentès').expect(201);
      await appeal(anna, 'Torno a demanar-ho').expect(409);

      const first = await findAppeal(anna);
      expect(first).toMatchObject({
        message: 'Va ser un malentès',
        user: { blocked: true },
        restriction: { reason: 'Insults' },
      });
      await answer(first!.appealId, {
        accept: false,
        resolution: 'Hi ha més casos',
      }).expect(204);
      await answer(first!.appealId, { accept: true }).expect(409);
      await expect(get('/me/moderation', anna)).resolves.toMatchObject({
        restriction: { reason: 'Insults' },
        blockAppeal: { status: 'REJECTED', resolution: 'Hi ha més casos' },
      });

      await appeal(anna, 'Ho sento, no passarà més').expect(201);
      const second = await findAppeal(anna);
      await answer(second!.appealId, { accept: true }).expect(204);
      await expect(get('/me/moderation', anna)).resolves.toMatchObject({
        restriction: null,
      });
      await writeIncident(anna);
    });

    it('unblocking an account also answers its appeal', async () => {
      await block(anna).expect(200);
      await appeal(anna, 'Va ser un malentès').expect(201);
      expect(await findAppeal(anna)).toBeDefined();
      await unblock(anna).expect(200);
      expect(await findAppeal(anna)).toBeUndefined();
    });
  });

  describe('incidents', () => {
    const find = async (incidentId: string, status = 'ACTIVE') =>
      (
        await get<AdminIncidentsPageDto>(
          `/admin/incidents?status=${status}&search=${tag}&limit=100`,
        )
      ).items.find((item) => item.incidentId === incidentId);

    it('closes one, which stays in the history', async () => {
      const incidentId = await writeIncident(marta);
      expect(await find(incidentId)).toMatchObject({
        line: 'V15',
        stop: null,
        author: { userId: marta.user.userId },
      });

      const close = () =>
        http().post(`/admin/incidents/${incidentId}/close`).set(as(admin));
      await close().expect(204);
      await close().expect(409);
      expect(await find(incidentId)).toBeUndefined();
      expect(await find(incidentId, 'EXPIRED')).toBeDefined();
    });

    const validate = (incidentId: string, validation: string) =>
      http()
        .post(`/admin/incidents/${incidentId}/validation`)
        .set(as(admin))
        .send({ validation });
    const listed = async (account?: AuthResponseDto, path = '/incidents') => {
      const req = http().get(`${path}?routeId=${routeId}`);
      const { body } = await (account ? req.set(as(account)) : req).expect(200);
      return (body as { incidentId: string; validation: string }[]).map(
        (item) => [item.incidentId, item.validation],
      );
    };

    it('dismisses one: only its author still sees it', async () => {
      const incidentId = await writeIncident(marta);
      expect(await listed()).toContainEqual([incidentId, 'UNCONFIRMED']);
      await report(jordi, 'INCIDENT', incidentId).expect(201);

      await validate(incidentId, 'DISMISSED').expect(204);

      expect(await listed()).not.toContainEqual([
        incidentId,
        expect.anything(),
      ]);
      await http().get(`/incidents/${incidentId}`).expect(404);
      await http().get(`/incidents/${incidentId}`).set(as(marta)).expect(200);
      expect(await listed(marta, '/me/incidents')).toContainEqual([
        incidentId,
        'DISMISSED',
      ]);
      await report(anna, 'INCIDENT', incidentId).expect(404);
      expect(await findReport(incidentId)).toBeUndefined();
      expect(await findReport(incidentId, 'RESOLVED')).toBeDefined();

      // It was a mistake
      await validate(incidentId, 'CONFIRMED').expect(204);
      expect(await listed()).toContainEqual([incidentId, 'CONFIRMED']);
    });

    it('confirms one, until its author changes what it says', async () => {
      const incidentId = await writeIncident(marta);
      await report(jordi, 'INCIDENT', incidentId, 'MISINFORMATION').expect(201);
      await report(anna, 'INCIDENT', incidentId, 'OFFENSIVE').expect(201);

      await validate(incidentId, 'CONFIRMED').expect(204);

      expect(await find(incidentId)).toMatchObject({ validation: 'CONFIRMED' });
      const pending = await findReport(incidentId);
      expect(pending!.reports.map((r) => r.reason)).toEqual(['OFFENSIVE']);

      const edit = async (body: object) =>
        (
          await http()
            .patch(`/incidents/${incidentId}`)
            .set(as(marta))
            .send(body)
            .expect(200)
        ).body as { validation: string };
      const endsAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      expect(await edit({ endsAt })).toMatchObject({ validation: 'CONFIRMED' });
      expect(await edit({ description: `Tallada ${tag}` })).toMatchObject({
        validation: 'UNCONFIRMED',
      });
    });

    it('does not review an official one', async () => {
      const { incidentId } = await db!.getRepository(Incident).save({
        type: TIncident.DELAY,
        source: TDataSource.OFFICIAL,
        agencyId,
        routeId,
        description: `Oficial ${tag}`,
        startsAt: new Date(),
      });
      await validate(incidentId, 'DISMISSED').expect(409);
      await validate(randomUUID(), 'DISMISSED').expect(404);

      const waiting = await get<AdminIncidentsPageDto>(
        `/admin/incidents?validation=UNCONFIRMED&search=${tag}&limit=100`,
      );
      expect(waiting.items.map((item) => item.source)).not.toContain(
        'OFFICIAL',
      );
    });

    it('deletes one, with its pending reports', async () => {
      const incidentId = await writeIncident(marta);
      await report(jordi, 'INCIDENT', incidentId).expect(201);
      const remove = () =>
        http().delete(`/admin/incidents/${incidentId}`).set(as(admin));
      await remove().expect(204);
      await remove().expect(404);

      expect(
        await db!.getRepository(Incident).findOneBy({ incidentId }),
      ).toBeNull();
      expect(await findReport(incidentId)).toBeUndefined();
      expect(await findReport(incidentId, 'RESOLVED')).toBeDefined();
    });
  });
});
