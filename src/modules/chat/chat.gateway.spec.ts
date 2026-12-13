import type { AddressInfo } from 'node:net';
import {
  AuthenticationModule,
  AuthenticationRegistry,
  type Duration,
  JwtBearerProvider,
  type JwtClaims,
  TokenService,
} from '@nestjs/authentication';
import {
  ConflictException,
  type INestApplication,
  Injectable,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { io, type Socket } from 'socket.io-client';
import type { User } from '../../database/entities/user/user.entity';
import { ChatRateLimiter, rateLimitedException } from './chat-rate-limiter';
import { AccountBlockedException } from '../moderation/account-blocked.exception';
import { BlocksService } from '../moderation/blocks.service';
import { ChatGateway } from './chat.gateway';
import { ChatService } from './chat.service';
import { ChatErrorCode } from './enums/chat-error-code.enum';

const marta = {
  userId: '6f1c2e3d-0000-4000-8000-000000000001',
  preferredName: 'Marta',
} as User;
const V15 = 'a1b2c3d4-0000-4000-8000-000000000001';
const H12 = 'a1b2c3d4-0000-4000-8000-000000000002';
const MESSAGE = 'd4e5f6a7-0000-4000-8000-000000000004';

/** A message as ChatService returns it. */
const saved = {
  messageId: MESSAGE,
  routeId: V15,
  content: 'El V15 va lleno',
  createdAt: new Date('2026-12-08T08:00:00Z'),
  author: { userId: marta.userId, preferredName: 'Marta' },
};
/** The same message as it reaches a socket, in JSON. */
const received = { ...saved, createdAt: '2026-12-08T08:00:00.000Z' };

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

// The gateway on a real socket.io server, with sockets of socket.io-client
describe('ChatGateway', () => {
  let app: INestApplication;
  let url: string;
  let token: string;
  const service = { assertLine: jest.fn(), create: jest.fn() };
  // Its limits have their own tests: here it lets everything through
  const rateLimiter = { consume: jest.fn(), remember: jest.fn() };
  const blocks = { assertNotBlocked: jest.fn() };
  const sockets: Socket[] = [];

  /** The gateway on a listening app whose access tokens last `ttl`. */
  async function start(
    ttl: Duration,
  ): Promise<{ app: INestApplication; url: string }> {
    const moduleRef = await Test.createTestingModule({
      imports: [
        AuthenticationModule.forRoot({
          globalGuard: false,
          accessToken: { key: 'test-secret-of-at-least-32-characters', ttl },
          refreshToken: false,
        }),
      ],
      providers: [
        ChatGateway,
        TestJwtAuth,
        { provide: ChatService, useValue: service },
        { provide: ChatRateLimiter, useValue: rateLimiter },
        { provide: BlocksService, useValue: blocks },
      ],
    }).compile();

    const started = moduleRef.createNestApplication({ logger: false });
    // The same pipe as setup-app.ts: Nest runs global pipes on gateways too
    started.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await started.listen(0, '127.0.0.1');
    const { port } = started.getHttpServer().address() as AddressInfo;
    return { app: started, url: `http://127.0.0.1:${port}/chat` };
  }

  beforeAll(async () => {
    ({ app, url } = await start('15m'));
    token = (await app.get(TokenService).issue(marta.userId)).accessToken;
  });

  beforeEach(() => {
    jest.resetAllMocks();
    service.assertLine.mockResolvedValue(undefined);
  });

  afterEach(() => {
    for (const socket of sockets.splice(0)) {
      socket.disconnect();
    }
  });

  afterAll(async () => {
    await app?.close();
  });

  /** A connected socket, with `auth` as its handshake. */
  async function connect(
    auth: { token?: string } = {},
    at = url,
  ): Promise<Socket> {
    const socket = io(at, {
      transports: ['websocket'],
      auth,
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

  const signedIn = () => connect({ token });

  /** Emits an event and resolves with its ack. */
  const emit = (socket: Socket, event: string, payload: unknown) =>
    socket.timeout(2000).emitWithAck(event, payload) as Promise<unknown>;

  /** The payloads of an event that the socket receives from now on. */
  function listen(socket: Socket, event: string): unknown[] {
    const payloads: unknown[] = [];
    socket.on(event, (payload: unknown) => payloads.push(payload));
    return payloads;
  }

  /** Gives the server time to send what it would send. */
  const settle = () => new Promise((resolve) => setTimeout(resolve, 100));

  const failure = (
    statusCode: number,
    errorCode: string,
    message: unknown = expect.anything(),
  ) => ({ ok: false, error: { statusCode, errorCode, message } });

  describe('room:join', () => {
    it('joins the chat of a line, without a token', async () => {
      const socket = await connect();

      await expect(
        emit(socket, 'room:join', { routeId: V15 }),
      ).resolves.toEqual({ ok: true, room: `route:${V15}` });
      expect(service.assertLine).toHaveBeenCalledWith(V15);
    });

    it('joins a chat once, lowercasing its id', async () => {
      const socket = await connect();

      await emit(socket, 'room:join', { routeId: V15.toUpperCase() });
      await expect(
        emit(socket, 'room:join', { routeId: V15 }),
      ).resolves.toEqual({ ok: true, room: `route:${V15}` });
      expect(service.assertLine).toHaveBeenCalledTimes(1);
    });

    it('answers chat_not_found to a line that does not exist', async () => {
      service.assertLine.mockRejectedValue(
        new NotFoundException(`Line ${V15} not found`, {
          errorCode: ChatErrorCode.CHAT_NOT_FOUND,
        }),
      );
      const socket = await connect();

      await expect(
        emit(socket, 'room:join', { routeId: V15 }),
      ).resolves.toEqual(
        failure(404, 'chat_not_found', `Line ${V15} not found`),
      );
    });

    it('answers invalid_payload to a payload without routeId', async () => {
      const socket = await connect();

      await expect(emit(socket, 'room:join', {})).resolves.toEqual(
        failure(400, 'invalid_payload', ['routeId must be a UUID']),
      );
      expect(service.assertLine).not.toHaveBeenCalled();
    });

    it('lets a socket be in 5 chats at most', async () => {
      const socket = await connect();
      for (let i = 1; i <= 5; i++) {
        const routeId = `a1b2c3d4-0000-4000-8000-00000000001${i}`;
        await expect(emit(socket, 'room:join', { routeId })).resolves.toEqual(
          expect.objectContaining({ ok: true }),
        );
      }

      await expect(
        emit(socket, 'room:join', { routeId: V15 }),
      ).resolves.toEqual(failure(429, 'too_many_rooms'));
    });
  });

  describe('message:send', () => {
    it('sends a message to the rest of its room, and to the sender in the ack', async () => {
      service.create.mockResolvedValue(saved);
      const [sender, reader, elsewhere] = await Promise.all([
        signedIn(),
        connect(),
        connect(),
      ]);
      await emit(sender, 'room:join', { routeId: V15 });
      await emit(reader, 'room:join', { routeId: V15 });
      await emit(elsewhere, 'room:join', { routeId: H12 });
      const toSender = listen(sender, 'message:new');
      const toElsewhere = listen(elsewhere, 'message:new');
      const toReader = new Promise((resolve) =>
        reader.once('message:new', resolve),
      );

      const ack = await emit(sender, 'message:send', {
        routeId: V15,
        content: '  El V15\n va lleno ',
      });

      expect(ack).toEqual({ ok: true, message: received });
      await expect(toReader).resolves.toEqual(received);
      expect(service.create).toHaveBeenCalledWith(marta.userId, {
        routeId: V15,
        content: 'El V15 va lleno',
      });
      expect(rateLimiter.consume).toHaveBeenCalledWith(
        marta.userId,
        V15,
        'El V15 va lleno',
      );
      expect(rateLimiter.remember).toHaveBeenCalledWith(
        marta.userId,
        V15,
        'El V15 va lleno',
      );
      await settle();
      expect(toSender).toEqual([]);
      expect(toElsewhere).toEqual([]);
    });

    it('answers rate_limited, with when to retry, over the limits', async () => {
      rateLimiter.consume.mockImplementation(() => {
        throw rateLimitedException(6000);
      });
      const socket = await signedIn();
      await emit(socket, 'room:join', { routeId: V15 });

      await expect(
        emit(socket, 'message:send', { routeId: V15, content: 'Hola' }),
      ).resolves.toEqual({
        ok: false,
        error: expect.objectContaining({
          statusCode: 429,
          errorCode: 'rate_limited',
          retryAfterMs: 6000,
        }),
      });
      expect(service.create).not.toHaveBeenCalled();
    });

    it('answers duplicate_message to a repeated message', async () => {
      rateLimiter.consume.mockImplementation(() => {
        throw new ConflictException('Repeated', {
          errorCode: ChatErrorCode.DUPLICATE_MESSAGE,
        });
      });
      const socket = await signedIn();
      await emit(socket, 'room:join', { routeId: V15 });

      await expect(
        emit(socket, 'message:send', { routeId: V15, content: 'Hola' }),
      ).resolves.toEqual(failure(409, 'duplicate_message', 'Repeated'));
      expect(service.create).not.toHaveBeenCalled();
    });

    it('does not remember a message that failed to save', async () => {
      service.create.mockRejectedValue(new Error('connection lost'));
      const socket = await signedIn();
      await emit(socket, 'room:join', { routeId: V15 });

      await expect(
        emit(socket, 'message:send', { routeId: V15, content: 'Hola' }),
      ).resolves.toEqual(failure(500, 'internal_error'));
      expect(rateLimiter.remember).not.toHaveBeenCalled();
    });

    it('answers 401 without a token, even in the room', async () => {
      const socket = await connect();
      await emit(socket, 'room:join', { routeId: V15 });

      await expect(
        emit(socket, 'message:send', { routeId: V15, content: 'Hola' }),
      ).resolves.toEqual({
        ok: false,
        error: expect.objectContaining({ statusCode: 401 }),
      });
      expect(service.create).not.toHaveBeenCalled();
    });

    it('lets an invalid token connect, to read but not to write', async () => {
      const socket = await connect({ token: 'nope' });

      await expect(
        emit(socket, 'room:join', { routeId: V15 }),
      ).resolves.toEqual(expect.objectContaining({ ok: true }));
      await expect(
        emit(socket, 'message:send', { routeId: V15, content: 'Hola' }),
      ).resolves.toEqual({
        ok: false,
        error: expect.objectContaining({ statusCode: 401 }),
      });
    });

    it('answers not_in_room to a chat the socket has not joined', async () => {
      const socket = await signedIn();

      await expect(
        emit(socket, 'message:send', { routeId: V15, content: 'Hola' }),
      ).resolves.toEqual(failure(403, 'not_in_room'));
      expect(service.create).not.toHaveBeenCalled();
    });

    it('answers invalid_payload to an empty message once sanitized', async () => {
      const socket = await signedIn();
      await emit(socket, 'room:join', { routeId: V15 });

      await expect(
        emit(socket, 'message:send', { routeId: V15, content: ' \n ' }),
      ).resolves.toEqual(failure(400, 'invalid_payload'));
    });

    it('sends the error as an exception event to an emit without ack', async () => {
      const socket = await connect();
      const exception = new Promise((resolve) =>
        socket.once('exception', resolve),
      );

      socket.emit('message:send', { routeId: V15, content: 'Hola' });

      await expect(exception).resolves.toEqual(
        expect.objectContaining({ statusCode: 401 }),
      );
    });

    it('answers 401 once the token expires, until the app reconnects with a fresh one', async () => {
      service.create.mockResolvedValue(saved);
      // Real time, not fake timers: socket.io would see its pings expire.
      // `exp` is in seconds, so a token of 3 s expires 2 to 3 s after it is
      // issued
      const short = await start('3s');
      try {
        const tokens = short.app.get(TokenService);
        const socket = await connect(
          { token: (await tokens.issue(marta.userId)).accessToken },
          short.url,
        );
        await emit(socket, 'room:join', { routeId: V15 });
        const send = () =>
          emit(socket, 'message:send', { routeId: V15, content: 'Hola' });

        await new Promise((resolve) => setTimeout(resolve, 3100));
        await expect(send()).resolves.toEqual({
          ok: false,
          error: expect.objectContaining({ statusCode: 401 }),
        });

        // What the app does then, after POST /auth/refresh
        socket.auth = {
          token: (await tokens.issue(marta.userId)).accessToken,
        };
        const reconnected = new Promise<void>((resolve) =>
          socket.once('connect', () => resolve()),
        );
        socket.disconnect().connect();
        await reconnected;
        await emit(socket, 'room:join', { routeId: V15 });

        await expect(send()).resolves.toEqual(
          expect.objectContaining({ ok: true }),
        );
      } finally {
        await short.app.close();
      }
    }, 10_000);
  });

  describe('room:leave', () => {
    it('stops a socket from writing to the chat it left', async () => {
      const socket = await signedIn();
      await emit(socket, 'room:join', { routeId: V15 });

      await expect(
        emit(socket, 'room:leave', { routeId: V15 }),
      ).resolves.toEqual({ ok: true });
      await expect(
        emit(socket, 'message:send', { routeId: V15, content: 'Hola' }),
      ).resolves.toEqual(failure(403, 'not_in_room'));
    });
  });

  describe('notifyDeleted', () => {
    it('tells the sockets of the chat that a message was deleted', async () => {
      const [reader, elsewhere] = await Promise.all([connect(), connect()]);
      await emit(reader, 'room:join', { routeId: V15 });
      await emit(elsewhere, 'room:join', { routeId: H12 });
      const toElsewhere = listen(elsewhere, 'message:deleted');
      const toReader = new Promise((resolve) =>
        reader.once('message:deleted', resolve),
      );

      app.get(ChatGateway).notifyDeleted({ messageId: MESSAGE, routeId: V15 });

      await expect(toReader).resolves.toEqual({
        messageId: MESSAGE,
        routeId: V15,
      });
      await settle();
      expect(toElsewhere).toEqual([]);
    });
  });

  it('refuses the messages of a blocked account, and says why', async () => {
    const socket = await signedIn();
    await emit(socket, 'room:join', { routeId: V15 });
    // Blocked with the socket already open
    blocks.assertNotBlocked.mockRejectedValue(
      new AccountBlockedException({
        reason: 'Spam',
        blockedAt: new Date('2026-12-12T08:00:00Z'),
        blockedUntil: null,
      }),
    );

    await expect(
      emit(socket, 'message:send', { routeId: V15, content: 'Hola' }),
    ).resolves.toEqual({
      ok: false,
      error: {
        statusCode: 403,
        errorCode: 'account_blocked',
        message: 'Your account is blocked from taking part in the community',
        restriction: {
          reason: 'Spam',
          blockedAt: '2026-12-12T08:00:00.000Z',
          blockedUntil: null,
        },
      },
    });
    expect(blocks.assertNotBlocked).toHaveBeenCalledWith(marta.userId);
    expect(service.create).not.toHaveBeenCalled();
  });
});
