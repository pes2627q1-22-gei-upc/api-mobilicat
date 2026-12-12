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
import { ChatController } from './chat.controller';
import { ChatGateway } from './chat.gateway';
import { ChatService } from './chat.service';

const marta = {
  userId: '6f1c2e3d-0000-4000-8000-000000000001',
  nickname: 'marta.vila',
} as User;
const LINE = 'a1b2c3d4-0000-4000-8000-000000000001';
const MESSAGE = 'd4e5f6a7-0000-4000-8000-000000000004';
const PATH = '/chat/messages';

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

describe('ChatController', () => {
  let app: INestApplication<App>;
  let token: string;
  const service = { findPage: jest.fn(), remove: jest.fn() };
  const gateway = { notifyDeleted: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        AuthenticationModule.forRoot({
          globalGuard: false,
          accessToken: { key: 'test-secret-of-at-least-32-characters' },
          refreshToken: false,
        }),
      ],
      controllers: [ChatController],
      providers: [
        TestJwtAuth,
        { provide: ChatService, useValue: service },
        { provide: ChatGateway, useValue: gateway },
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

  describe('GET /chat/messages', () => {
    it('returns a page without a token', async () => {
      const page = { messages: [], nextCursor: null };
      service.findPage.mockResolvedValue(page);

      await http().get(`${PATH}?routeId=${LINE}`).expect(200, page);
      expect(service.findPage).toHaveBeenCalledWith({
        routeId: LINE,
        limit: 30,
      });
    });

    it('passes the cursor and the limit, lowercasing the ids', async () => {
      service.findPage.mockResolvedValue({ messages: [], nextCursor: null });

      await http()
        .get(PATH)
        .query({
          routeId: LINE.toUpperCase(),
          before: MESSAGE.toUpperCase(),
          limit: 10,
        })
        .expect(200);
      expect(service.findPage).toHaveBeenCalledWith({
        routeId: LINE,
        before: MESSAGE,
        limit: 10,
      });
    });

    it.each([
      ['without routeId', ''],
      ['with a limit over 100', `?routeId=${LINE}&limit=101`],
    ])('answers 400 %s', async (_, query) => {
      await http().get(`${PATH}${query}`).expect(400);
      expect(service.findPage).not.toHaveBeenCalled();
    });
  });

  describe('DELETE /chat/messages/:messageId', () => {
    it('answers 401 without a token', async () => {
      await http().delete(`${PATH}/${MESSAGE}`).expect(401);
      expect(service.remove).not.toHaveBeenCalled();
    });

    it('deletes a message of the caller and tells its chat', async () => {
      const removed = { messageId: MESSAGE, routeId: LINE };
      service.remove.mockResolvedValue(removed);

      await http()
        .delete(`${PATH}/${MESSAGE.toUpperCase()}`)
        .set(auth())
        .expect(204);
      expect(service.remove).toHaveBeenCalledWith(marta.userId, MESSAGE);
      expect(gateway.notifyDeleted).toHaveBeenCalledWith(removed);
    });

    it('tells no chat when the message cannot be deleted', async () => {
      service.remove.mockRejectedValue(new NotFoundException());

      await http().delete(`${PATH}/${MESSAGE}`).set(auth()).expect(404);
      expect(gateway.notifyDeleted).not.toHaveBeenCalled();
    });

    it('answers 400 to an id that is not a UUID', async () => {
      await http().delete(`${PATH}/42`).set(auth()).expect(400);
      expect(service.remove).not.toHaveBeenCalled();
    });
  });
});
