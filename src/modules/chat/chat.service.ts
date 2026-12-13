import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ChatMessage } from '../../database/entities/community/chat-message.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { ChatMessageResponseDto } from './dto/chat-message-response.dto';
import { ChatPageResponseDto } from './dto/chat-page-response.dto';
import { ListMessagesQueryDto } from './dto/list-messages-query.dto';
import { SendMessageDto } from './dto/send-message.dto';
import { ChatErrorCode } from './enums/chat-error-code.enum';

/** A message as the API returns it. `user` must be loaded. */
function toResponse(message: ChatMessage): ChatMessageResponseDto {
  return {
    messageId: message.messageId,
    routeId: message.routeId,
    content: message.content,
    createdAt: message.createdAt,
    // Only what anyone can see of the author: the chat is public
    author: message.user
      ? {
          userId: message.user.userId,
          preferredName: message.user.preferredName,
        }
      : null,
  };
}

@Injectable()
export class ChatService {
  constructor(
    @InjectRepository(ChatMessage)
    private readonly messagesRepo: Repository<ChatMessage>,
    @InjectRepository(Route) private readonly routesRepo: Repository<Route>,
  ) {}

  /**
   * A page of the chat of a line, the latest message first. `before` is the
   * last message of the previous page, so messages sent in the meantime do
   * not shift the pages.
   */
  async findPage({
    routeId,
    before,
    limit,
  }: ListMessagesQueryDto): Promise<ChatPageResponseDto> {
    await this.assertLine(routeId);

    const query = this.messagesRepo
      .createQueryBuilder('message')
      .leftJoinAndSelect('message.user', 'user')
      .where('message.routeId = :routeId', { routeId })
      .orderBy('message.createdAt', 'DESC')
      .addOrderBy('message.messageId', 'DESC')
      // One more than the page, to know whether another one follows
      .limit(limit + 1);
    if (before) {
      await this.assertCursor(routeId, before);
      // Compared in SQL: created_at keeps microseconds, a Date only
      // milliseconds. The subquery also reads the cursor if it was deleted
      // since the previous page
      query.andWhere(
        '("message"."created_at", "message"."message_id") < ' +
          '(SELECT "b"."created_at", "b"."message_id" FROM "chat_messages" "b" ' +
          'WHERE "b"."message_id" = :before)',
        { before },
      );
    }

    const rows = await query.getMany();
    const messages = rows.slice(0, limit);
    return {
      messages: messages.map(toResponse),
      nextCursor: rows.length > limit ? messages.at(-1)!.messageId : null,
    };
  }

  /** Saves a message of the user in the chat of a line. */
  async create(
    userId: string,
    { routeId, content }: SendMessageDto,
  ): Promise<ChatMessageResponseDto> {
    await this.assertLine(routeId);

    const { messageId } = await this.messagesRepo.save(
      this.messagesRepo.create({ userId, routeId, content }),
    );
    // Read back with the author and the createdAt of Postgres
    const message = await this.messagesRepo.findOneOrFail({
      where: { messageId },
      relations: { user: true },
    });
    return toResponse(message);
  }

  /**
   * Deletes a message of the user with a soft delete, and returns it so that
   * the chat can drop it: 404 if it does not exist or is already deleted,
   * 403 if someone else wrote it.
   */
  async remove(userId: string, messageId: string): Promise<ChatMessage> {
    const message = await this.messagesRepo.findOneBy({ messageId });
    if (!message) {
      throw new NotFoundException(`Message ${messageId} not found`);
    }
    if (message.userId !== userId) {
      throw new ForbiddenException('Only its author can delete a message');
    }
    await this.messagesRepo.softDelete({ messageId, userId });
    return message;
  }

  /** 404 unless the line exists, so it has a chat. */
  async assertLine(routeId: string): Promise<void> {
    if (!(await this.routesRepo.existsBy({ routeId }))) {
      throw new NotFoundException(`Line ${routeId} not found`, {
        errorCode: ChatErrorCode.CHAT_NOT_FOUND,
      });
    }
  }

  /** 400 unless `before` is a message of the line, deleted or not. */
  private async assertCursor(routeId: string, before: string): Promise<void> {
    const exists = await this.messagesRepo.exists({
      where: { messageId: before, routeId },
      withDeleted: true,
    });
    if (!exists) {
      throw new BadRequestException('before is not a message of this line');
    }
  }
}
