import { CurrentUser, WsAuthenticator } from '@nestjs/authentication';
import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  UseFilters,
} from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  type OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
// Types only: a class as metatype would go through the ValidationPipe
import type { Namespace, Socket } from 'socket.io';
import type { ChatMessage } from '../../database/entities/community/chat-message.entity';
import type { User } from '../../database/entities/user/user.entity';
import { Auth } from '../auth/decorators/auth.decorator';
import { BlocksService } from '../moderation/blocks.service';
import { ChatRateLimiter } from './chat-rate-limiter';
import { ChatWsExceptionFilter } from './chat-ws-exception.filter';
import {
  CHAT_MAX_PAYLOAD_BYTES,
  CHAT_MAX_ROOMS_PER_SOCKET,
} from './chat.constants';
import { ChatService } from './chat.service';
import type { ChatMessageResponseDto } from './dto/chat-message-response.dto';
import { ChatTargetDto } from './dto/chat-target.dto';
import { SendMessageDto } from './dto/send-message.dto';
import { ChatErrorCode } from './enums/chat-error-code.enum';
import { roomOf } from './helpers/chat-room.helper';

/** What `message:deleted` carries. */
export type DeletedMessage = Pick<ChatMessage, 'messageId' | 'routeId'>;

/**
 * Real-time chat of the lines, at the `/chat` namespace: a room per line. The
 * history is read with GET /chat/messages. Every event is acknowledged with
 * `{ ok: true, ... }` or, through ChatWsExceptionFilter, `{ ok: false, error }`.
 */
@UseFilters(ChatWsExceptionFilter)
@WebSocketGateway({
  namespace: 'chat',
  maxHttpBufferSize: CHAT_MAX_PAYLOAD_BYTES,
})
export class ChatGateway implements OnGatewayConnection {
  @WebSocketServer()
  private readonly server: Namespace;

  constructor(
    private readonly chatService: ChatService,
    private readonly rateLimiter: ChatRateLimiter,
    private readonly wsAuthenticator: WsAuthenticator,
    private readonly blocks: BlocksService,
  ) {}

  /**
   * Signs the socket in with `auth.token`. Not required: without a token, or
   * with an invalid one, the socket can read but not write.
   */
  async handleConnection(client: Socket): Promise<void> {
    // Nest runs no guards on connection
    await this.wsAuthenticator.authenticateConnection(client, client.request, {
      required: false,
    });
  }

  @SubscribeMessage('room:join')
  async join(
    @ConnectedSocket() client: Socket,
    @MessageBody() { routeId }: ChatTargetDto,
  ): Promise<{ ok: true; room: string }> {
    const room = roomOf(routeId);
    if (!client.rooms.has(room)) {
      // client.rooms also holds the socket's own room, named after its id
      if (client.rooms.size - 1 >= CHAT_MAX_ROOMS_PER_SOCKET) {
        throw new HttpException(
          `A socket can be in ${CHAT_MAX_ROOMS_PER_SOCKET} chats at most`,
          HttpStatus.TOO_MANY_REQUESTS,
          { errorCode: ChatErrorCode.TOO_MANY_ROOMS },
        );
      }
      await this.chatService.assertLine(routeId);
      await client.join(room);
    }
    return { ok: true, room };
  }

  @SubscribeMessage('room:leave')
  async leave(
    @ConnectedSocket() client: Socket,
    @MessageBody() { routeId }: ChatTargetDto,
  ): Promise<{ ok: true }> {
    await client.leave(roomOf(routeId));
    return { ok: true };
  }

  /**
   * Saves a message and sends it to the rest of its room. The sender gets it
   * in the ack, not as `message:new`. Within the limits of ChatRateLimiter.
   */
  @SubscribeMessage('message:send')
  @Auth()
  async send(
    @ConnectedSocket() client: Socket,
    // The user of this message: @AuthUser() reads client.user, which the
    // messages of a socket share
    @CurrentUser() user: User,
    @MessageBody() dto: SendMessageDto,
  ): Promise<{ ok: true; message: ChatMessageResponseDto }> {
    const room = roomOf(dto.routeId);
    if (!client.rooms.has(room)) {
      throw new ForbiddenException(
        'Join the chat of the line before writing in it',
        { errorCode: ChatErrorCode.NOT_IN_ROOM },
      );
    }
    // Checked on every message: a block also stops the open sockets
    await this.blocks.assertNotBlocked(user.userId);
    this.rateLimiter.consume(user.userId, dto.routeId, dto.content);
    const message = await this.chatService.create(user.userId, dto);
    this.rateLimiter.remember(user.userId, dto.routeId, dto.content);
    client.to(room).emit('message:new', message);
    return { ok: true, message };
  }

  /** Takes a deleted message out of the screens that show its chat. */
  notifyDeleted({ messageId, routeId }: DeletedMessage): void {
    const deleted: DeletedMessage = { messageId, routeId };
    this.server.to(roomOf(routeId)).emit('message:deleted', deleted);
  }
}
