import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';

/**
 * Who wrote a message, as anyone can see it, signed in or not: never the
 * nickname (the login name) or the email.
 */
export class ChatAuthorResponseDto {
  @Expose()
  @ApiProperty({ format: 'uuid' })
  userId: string;

  @Expose()
  @ApiProperty({ description: 'Name shown in the app' })
  preferredName: string;
}

export class ChatMessageResponseDto {
  @Expose()
  @ApiProperty({ format: 'uuid' })
  messageId: string;

  @Expose()
  @ApiProperty({ format: 'uuid', description: 'The line of the chat' })
  routeId: string;

  @Expose()
  @ApiProperty()
  content: string;

  @Expose()
  @ApiProperty({ format: 'date-time' })
  createdAt: Date;

  @Expose()
  @Type(() => ChatAuthorResponseDto)
  @ApiProperty({
    type: ChatAuthorResponseDto,
    nullable: true,
    description:
      'Null when the account was deleted. The app compares userId with ' +
      'its own to tell its messages',
  })
  author: ChatAuthorResponseDto | null;
}
