import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ChatMessage } from '../../database/entities/community/chat-message.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import type { User } from '../../database/entities/user/user.entity';
import { ChatService } from './chat.service';

const MARTA = '6f1c2e3d-0000-4000-8000-000000000001';
const JORDI = '6f1c2e3d-0000-4000-8000-000000000002';
const V15 = 'a1b2c3d4-0000-4000-8000-000000000001';
const M1 = 'd4e5f6a7-0000-4000-8000-000000000001';
const M2 = 'd4e5f6a7-0000-4000-8000-000000000002';
const M3 = 'd4e5f6a7-0000-4000-8000-000000000003';

const marta = {
  userId: MARTA,
  nickname: 'marta.vila',
  email: 'marta@example.com',
  preferredName: 'Marta',
} as User;

/** A message of Marta in the chat of the V15, as the repository returns it. */
function message(
  messageId: string,
  fields: Partial<ChatMessage> = {},
): ChatMessage {
  return {
    messageId,
    userId: MARTA,
    user: marta,
    routeId: V15,
    content: 'El V15 va lleno',
    createdAt: new Date('2026-12-08T08:00:00Z'),
    deletedAt: null,
    ...fields,
  } as ChatMessage;
}

/** The API shape of message(). */
const response = (messageId: string) => ({
  messageId,
  routeId: V15,
  content: 'El V15 va lleno',
  createdAt: new Date('2026-12-08T08:00:00Z'),
  author: { userId: MARTA, preferredName: 'Marta' },
});

describe('ChatService', () => {
  let service: ChatService;
  const messagesRepo = {
    createQueryBuilder: jest.fn(),
    exists: jest.fn(),
    findOneBy: jest.fn(),
    findOneOrFail: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    softDelete: jest.fn(),
  };
  const routesRepo = { existsBy: jest.fn() };

  /** A query builder whose query returns these rows. */
  function queryReturning(rows: ChatMessage[]) {
    const query = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue(rows),
    };
    messagesRepo.createQueryBuilder.mockReturnValue(query);
    return query;
  }

  beforeEach(async () => {
    jest.resetAllMocks();
    routesRepo.existsBy.mockResolvedValue(true);

    const moduleRef = await Test.createTestingModule({
      providers: [
        ChatService,
        { provide: getRepositoryToken(ChatMessage), useValue: messagesRepo },
        { provide: getRepositoryToken(Route), useValue: routesRepo },
      ],
    }).compile();

    service = moduleRef.get(ChatService);
  });

  describe('findPage', () => {
    it('returns the latest messages of the line, in the API shape', async () => {
      const query = queryReturning([message(M3), message(M2)]);

      const page = await service.findPage({ routeId: V15, limit: 30 });

      expect(routesRepo.existsBy).toHaveBeenCalledWith({ routeId: V15 });
      expect(query.where).toHaveBeenCalledWith('message.routeId = :routeId', {
        routeId: V15,
      });
      expect(query.orderBy).toHaveBeenCalledWith('message.createdAt', 'DESC');
      expect(query.addOrderBy).toHaveBeenCalledWith(
        'message.messageId',
        'DESC',
      );
      // One more, to know whether another page follows
      expect(query.limit).toHaveBeenCalledWith(31);
      expect(query.andWhere).not.toHaveBeenCalled();
      expect(page).toEqual({
        messages: [response(M3), response(M2)],
        nextCursor: null,
      });
    });

    it('gives the last message as the cursor when more follow', async () => {
      queryReturning([message(M3), message(M2), message(M1)]);

      const page = await service.findPage({ routeId: V15, limit: 2 });

      expect(page).toEqual({
        messages: [response(M3), response(M2)],
        nextCursor: M2,
      });
    });

    it('goes on from the cursor, even if it was deleted', async () => {
      messagesRepo.exists.mockResolvedValue(true);
      const query = queryReturning([message(M1)]);

      const page = await service.findPage({
        routeId: V15,
        before: M2,
        limit: 2,
      });

      expect(messagesRepo.exists).toHaveBeenCalledWith({
        where: { messageId: M2, routeId: V15 },
        withDeleted: true,
      });
      expect(query.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('"b"."message_id" = :before'),
        { before: M2 },
      );
      expect(page).toEqual({ messages: [response(M1)], nextCursor: null });
    });

    it('answers 400 to a cursor that is not a message of the line', async () => {
      messagesRepo.exists.mockResolvedValue(false);
      const query = queryReturning([]);

      await expect(
        service.findPage({ routeId: V15, before: M2, limit: 30 }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(query.getMany).not.toHaveBeenCalled();
    });

    it('answers 404 chat_not_found to a line that does not exist', async () => {
      routesRepo.existsBy.mockResolvedValue(false);

      const error = await service
        .findPage({ routeId: V15, limit: 30 })
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(NotFoundException);
      expect(error).toMatchObject({ errorCode: 'chat_not_found' });
      expect(messagesRepo.createQueryBuilder).not.toHaveBeenCalled();
    });

    it('has no author for a deleted account', async () => {
      queryReturning([message(M1, { user: null })]);

      const { messages } = await service.findPage({ routeId: V15, limit: 30 });

      expect(messages[0].author).toBeNull();
    });
  });

  describe('create', () => {
    it('saves the message of the user and returns it with its author', async () => {
      messagesRepo.create.mockImplementation(
        (fields: Partial<ChatMessage>) => ({ ...fields }),
      );
      messagesRepo.save.mockImplementation((fields: Partial<ChatMessage>) =>
        Promise.resolve({ ...fields, messageId: M1 }),
      );
      messagesRepo.findOneOrFail.mockResolvedValue(message(M1));

      const result = await service.create(MARTA, {
        routeId: V15,
        content: 'El V15 va lleno',
      });

      expect(messagesRepo.save).toHaveBeenCalledWith({
        userId: MARTA,
        routeId: V15,
        content: 'El V15 va lleno',
      });
      expect(messagesRepo.findOneOrFail).toHaveBeenCalledWith({
        where: { messageId: M1 },
        relations: { user: true },
      });
      expect(result).toEqual(response(M1));
    });

    it('answers 404 to a line that does not exist', async () => {
      routesRepo.existsBy.mockResolvedValue(false);

      await expect(
        service.create(MARTA, { routeId: V15, content: 'Hola' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(messagesRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('soft deletes a message of the user and returns it', async () => {
      messagesRepo.findOneBy.mockResolvedValue(message(M1));

      const removed = await service.remove(MARTA, M1);

      expect(messagesRepo.softDelete).toHaveBeenCalledWith({
        messageId: M1,
        userId: MARTA,
      });
      expect(removed).toEqual(message(M1));
    });

    it('answers 404 to a message that does not exist or is deleted', async () => {
      messagesRepo.findOneBy.mockResolvedValue(null);

      await expect(service.remove(MARTA, M1)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(messagesRepo.softDelete).not.toHaveBeenCalled();
    });

    it('answers 403 to a message of someone else', async () => {
      messagesRepo.findOneBy.mockResolvedValue(message(M1));

      await expect(service.remove(JORDI, M1)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(messagesRepo.softDelete).not.toHaveBeenCalled();
    });
  });
});
