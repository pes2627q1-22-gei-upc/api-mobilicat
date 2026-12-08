import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { ChatMessageResponseDto } from './chat-message-response.dto';

export class ChatPageResponseDto {
  @Expose()
  @Type(() => ChatMessageResponseDto)
  @ApiProperty({
    type: ChatMessageResponseDto,
    isArray: true,
    description: 'The latest message first',
  })
  messages: ChatMessageResponseDto[];

  @Expose()
  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Send it as `before` to load the older messages. Null when there are ' +
      'none',
  })
  nextCursor: string | null;
}
