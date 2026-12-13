import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ParseCanonicalUuidPipe } from '../../common/pipes/parse-canonical-uuid.pipe';
import { Auth } from '../auth/decorators/auth.decorator';
import { AuthUser } from '../auth/decorators/auth-user.decorator';
import { ChatGateway } from './chat.gateway';
import { ChatService } from './chat.service';
import { ChatPageResponseDto } from './dto/chat-page-response.dto';
import { ListMessagesQueryDto } from './dto/list-messages-query.dto';

const ID = 'messageId';

@ApiTags('chat')
@Controller('chat/messages')
export class ChatController {
  constructor(
    private readonly chatService: ChatService,
    private readonly chatGateway: ChatGateway,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Chat of a line',
    description:
      'A page of the public chat of a line, the latest message first. For ' +
      'the older ones, send the nextCursor of the page as `before`. Public.',
  })
  @ApiOkResponse({ type: ChatPageResponseDto })
  @ApiBadRequestResponse({
    description:
      'Invalid routeId or limit, or before is not a message of the line',
  })
  @ApiNotFoundResponse({ description: 'No line with that id' })
  findPage(@Query() query: ListMessagesQueryDto): Promise<ChatPageResponseDto> {
    return this.chatService.findPage(query);
  }

  @Delete(`:${ID}`)
  @Auth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete my message',
    description:
      'Takes it out of the chat, and out of the screens that show it ' +
      '(`message:deleted`). The message is kept, hidden, for moderation and ' +
      'for the export of your data.',
  })
  @ApiNoContentResponse({ description: 'Deleted' })
  @ApiBadRequestResponse({ description: 'Invalid id' })
  @ApiForbiddenResponse({ description: 'Not written by the caller' })
  @ApiNotFoundResponse({
    description: 'No message with that id, or already deleted',
  })
  async remove(
    @AuthUser('userId') userId: string,
    @Param(ID, ParseCanonicalUuidPipe) messageId: string,
  ): Promise<void> {
    const message = await this.chatService.remove(userId, messageId);
    this.chatGateway.notifyDeleted(message);
  }
}
