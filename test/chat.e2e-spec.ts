import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource, In } from 'typeorm';
import { setupApp } from '../src/common/setup-app';
import {
  type EnvironmentVariables,
  validateEnv,
} from '../src/config/env.validation';
import { DatabaseModule } from '../src/database/database.module';
import { ChatMessage } from '../src/database/entities/community/chat-message.entity';
import { Agency } from '../src/database/entities/gtfs/agency.entity';
import { Route } from '../src/database/entities/gtfs/route.entity';
import { User } from '../src/database/entities/user/user.entity';
import { TRoute } from '../src/database/enums/t-route.enum';
import { AuthModule } from '../src/modules/auth/auth.module';
import type { AuthResponseDto } from '../src/modules/auth/dto/auth-response.dto';
import { ChatModule } from '../src/modules/chat/chat.module';
import type { ChatPageResponseDto } from '../src/modules/chat/dto/chat-page-response.dto';

const PATH = '/chat/messages';

// Runs the Nest modules in-process against the PostGIS database configured by
// DATABASE_* or .env, with its migrations applied. Only the uniquely
// identified fixtures below are cleaned up.
describe('chat (e2e)', () => {
  const agencyId = randomUUID();
  const routeId = randomUUID();
  const otherRouteId = randomUUID();
  const email = (label: string) => `chat-${agencyId}-${label}@example.com`;
  const emails = [email('a'), email('b'), email('c')];

  let app: INestApplication<App>;
  let moduleRef: TestingModule | undefined;
  let db: DataSource | undefined;
  let socketUrl: string;
  let marta: AuthResponseDto;
  let jordi: AuthResponseDto;
  const sockets: Socket[] = [];

  const http = () => request(app.getHttpServer());
  const auth = (account: AuthResponseDto) => ({
    Authorization: `Bearer ${account.accessToken}`,
  });
  const page = async (query: Record<string, unknown>) =>
    (
      await http()
        .get(PATH)
        .query({ routeId, ...query })
        .expect(200)
    ).body as ChatPageResponseDto;

  /**
   * Inserts messages of Marta with these ids, one microsecond apart: all
   * of them in the same millisecond, which a JS Date cannot tell apart.
   */
  const insertMessages = async (ids: string[]) => {
    for (const [i, messageId] of ids.entries()) {
      await db!.query(
        'INSERT INTO "chat_messages" ("message_id", "user_id", "route_id", "content", "created_at") ' +
          'VALUES ($1, $2, $3, $4, $5)',
        [
          messageId,
          marta.user.userId,
          routeId,
          `Mensaje ${i + 1}`,
          `2026-12-08 08:00:00.12300${i + 1}+00`,
        ],
      );
    }
  };

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
        DatabaseModule,
        AuthModule,
        ChatModule,
      ],
    }).compile();
    db = moduleRef.get<DataSource>(DataSource);
    app = moduleRef.createNestApplication();
    setupApp(app);
    // Listening, for the sockets
    await app.listen(0, '127.0.0.1');
    const { port } = (app.getHttpServer() as Server).address() as AddressInfo;
    socketUrl = `http://127.0.0.1:${port}/chat`;

    await db.getRepository(Agency).insert({
      agencyId,
      agencyName: 'Chat E2E',
      agencyUrl: 'https://example.com',
      agencyTimezone: 'Europe/Madrid',
    });
    const line = {
      agencyId,
      routeType: TRoute.BUS,
      routeColor: 0xff0000ff,
      routeTextColor: 0xffffffff,
      routeDesc: null,
    };
    await db.getRepository(Route).insert([
      {
        ...line,
        routeId,
        sourceId: 'V15',
        routeShortName: 'V15',
        routeLongName: 'Barceloneta - Ronda de Dalt',
      },
      {
        ...line,
        routeId: otherRouteId,
        sourceId: 'H12',
        routeShortName: 'H12',
        routeLongName: 'Gornal - Besòs Verneda',
      },
    ]);

    const register = async (label: string, preferredName: string) => {
      const response = await http()
        .post('/auth/register')
        .send({
          nickname: `e2e_${agencyId.slice(0, 18).replaceAll('-', '')}_${label}`,
          email: email(label),
          password: randomUUID(),
          preferredName,
        })
        .expect(201);
      return response.body as AuthResponseDto;
    };
    marta = await register('a', 'Marta');
    jordi = await register('b', 'Jordi');
  });

  beforeEach(async () => {
    await db!
      .getRepository(ChatMessage)
      .delete({ routeId: In([routeId, otherRouteId]) });
  });

  afterEach(() => {
    for (const socket of sockets.splice(0)) {
      socket.disconnect();
    }
  });

  afterAll(async () => {
    try {
      if (db?.isInitialized) {
        try {
          // Their messages go with them (ON DELETE CASCADE)
          await db.getRepository(User).delete({ email: In(emails) });
        } finally {
          await db.getRepository(Agency).delete({ agencyId });
        }
      }
    } finally {
      if (app) await app.close();
      else await moduleRef?.close();
    }
  });

  it('answers 404 to a line that does not exist', async () => {
    await http().get(PATH).query({ routeId: randomUUID() }).expect(404);
  });

  it('pages the chat from the latest message, without gaps or repeats', async () => {
    const ids = [1, 2, 3, 4, 5].map(() => randomUUID());
    await insertMessages(ids);
    const [m1, m2, m3, m4, m5] = ids;

    const first = await page({ limit: 2 });
    expect(first.messages.map((m) => m.messageId)).toEqual([m5, m4]);
    expect(first.nextCursor).toBe(m4);

    const second = await page({ limit: 2, before: first.nextCursor });
    expect(second.messages.map((m) => m.messageId)).toEqual([m3, m2]);

    const last = await page({ limit: 2, before: second.nextCursor });
    expect(last.messages.map((m) => m.messageId)).toEqual([m1]);
    expect(last.nextCursor).toBeNull();
  });

  it('shows only the preferredName of the author', async () => {
    const messageId = randomUUID();
    await insertMessages([messageId]);

    const { messages } = await page({});

    expect(messages).toEqual([
      {
        messageId,
        routeId,
        content: 'Mensaje 1',
        createdAt: '2026-12-08T08:00:00.123Z',
        author: { userId: marta.user.userId, preferredName: 'Marta' },
      },
    ]);
  });

  it('lets only the author delete a message, keeping the row', async () => {
    const messageId = randomUUID();
    await insertMessages([messageId]);

    await http().delete(`${PATH}/${messageId}`).expect(401);
    await http().delete(`${PATH}/${messageId}`).set(auth(jordi)).expect(403);
    await http().delete(`${PATH}/${messageId}`).set(auth(marta)).expect(204);

    expect((await page({})).messages).toEqual([]);
    const row = await db!
      .getRepository(ChatMessage)
      .findOne({ where: { messageId }, withDeleted: true });
    expect(row?.deletedAt).toBeInstanceOf(Date);
    await http().delete(`${PATH}/${messageId}`).set(auth(marta)).expect(404);
  });

  it('goes on from a cursor that was deleted after its page', async () => {
    const ids = [1, 2, 3].map(() => randomUUID());
    await insertMessages(ids);
    const [m1, m2] = ids;

    const first = await page({ limit: 2 });
    expect(first.nextCursor).toBe(m2);
    await http().delete(`${PATH}/${m2}`).set(auth(marta)).expect(204);

    const second = await page({ limit: 2, before: first.nextCursor });
    expect(second.messages.map((m) => m.messageId)).toEqual([m1]);
  });

  it('shows no author for a deleted account, keeping its messages', async () => {
    const users = db!.getRepository(User);
    const { identifiers } = await users.insert({
      nickname: `e2e_${agencyId.slice(0, 18).replaceAll('-', '')}_c`,
      email: email('c'),
      preferredName: 'Pere',
    });
    const userId = identifiers[0].userId as string;
    await db!
      .getRepository(ChatMessage)
      .insert({ userId, routeId, content: 'Adéu' });
    // As DELETE /me does
    await users.softDelete({ userId });

    const { messages } = await page({});

    expect(messages).toEqual([
      expect.objectContaining({ content: 'Adéu', author: null }),
    ]);
  });

  it('answers 400 to a cursor that is not a message of the line', async () => {
    await http().get(PATH).query({ routeId, before: randomUUID() }).expect(400);
  });

  it('lets browsers open a socket from the origins of the API only', async () => {
    const [origin] = app
      .get<ConfigService<EnvironmentVariables, true>>(ConfigService)
      .get('CORS_ORIGINS', { infer: true });
    // The first request of a socket.io client in a browser
    const handshake = (from: string) =>
      http()
        .get('/socket.io/')
        .query({ EIO: 4, transport: 'polling' })
        .set('Origin', from)
        .expect(200);

    const allowed = await handshake(origin);
    const other = await handshake('https://example.com');

    expect(allowed.headers['access-control-allow-origin']).toBe(origin);
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });

  describe('sockets', () => {
    /** A connected socket, signed in as that account if one is given. */
    async function connect(account?: AuthResponseDto): Promise<Socket> {
      const socket = io(socketUrl, {
        transports: ['websocket'],
        auth: account ? { token: account.accessToken } : {},
        forceNew: true,
        reconnection: false,
      });
      sockets.push(socket);
      await new Promise<void>((resolve, reject) => {
        socket.once('connect', () => resolve());
        socket.once('connect_error', reject);
      });
      return socket;
    }

    /** Emits an event and resolves with its ack. */
    const emit = (socket: Socket, event: string, payload: unknown) =>
      socket.timeout(5000).emitWithAck(event, payload) as Promise<{
        ok: boolean;
        message?: { messageId: string };
        error?: unknown;
      }>;

    /** The next payload of an event. */
    const next = (socket: Socket, event: string) =>
      new Promise<unknown>((resolve) => socket.once(event, resolve));

    it('delivers a message to its line and to no other, and keeps it', async () => {
      const [writer, reader, elsewhere] = await Promise.all([
        connect(marta),
        connect(),
        connect(jordi),
      ]);
      await emit(writer, 'room:join', { routeId });
      await emit(reader, 'room:join', { routeId });
      await emit(elsewhere, 'room:join', { routeId: otherRouteId });
      const toElsewhere: unknown[] = [];
      elsewhere.on('message:new', (message: unknown) =>
        toElsewhere.push(message),
      );
      const toReader = next(reader, 'message:new');

      const ack = await emit(writer, 'message:send', {
        routeId,
        content: 'El V15 va lleno',
      });

      expect(ack).toEqual({
        ok: true,
        message: {
          messageId: expect.any(String),
          routeId,
          content: 'El V15 va lleno',
          createdAt: expect.any(String),
          author: { userId: marta.user.userId, preferredName: 'Marta' },
        },
      });
      await expect(toReader).resolves.toEqual(ack.message);
      expect((await page({})).messages).toEqual([ack.message]);
      // Time for a wrong delivery to arrive
      await new Promise((resolve) => setTimeout(resolve, 200));
      expect(toElsewhere).toEqual([]);
    });

    it('takes a message deleted with the API out of its open chats', async () => {
      const [writer, reader] = await Promise.all([connect(marta), connect()]);
      await emit(writer, 'room:join', { routeId });
      await emit(reader, 'room:join', { routeId });
      const { message } = await emit(writer, 'message:send', {
        routeId,
        content: 'Me he equivocado de línea',
      });
      const { messageId } = message!;
      const deleted = next(reader, 'message:deleted');

      await http().delete(`${PATH}/${messageId}`).set(auth(marta)).expect(204);

      await expect(deleted).resolves.toEqual({ messageId, routeId });
    });

    it('refuses the chat of a line that does not exist', async () => {
      const socket = await connect();

      await expect(
        emit(socket, 'room:join', { routeId: randomUUID() }),
      ).resolves.toEqual({
        ok: false,
        error: expect.objectContaining({
          statusCode: 404,
          errorCode: 'chat_not_found',
        }),
      });
    });

    it('refuses the same message twice in a row', async () => {
      const socket = await connect(jordi);
      await emit(socket, 'room:join', { routeId });
      const send = () =>
        emit(socket, 'message:send', { routeId, content: 'Hay obras' });

      await expect(send()).resolves.toEqual(
        expect.objectContaining({ ok: true }),
      );
      await expect(send()).resolves.toEqual({
        ok: false,
        error: expect.objectContaining({
          statusCode: 409,
          errorCode: 'duplicate_message',
        }),
      });
      expect((await page({})).messages).toHaveLength(1);
    });
  });
});
