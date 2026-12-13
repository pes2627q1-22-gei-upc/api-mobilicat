import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';
import { SanitizeText } from '../../../common/validation/sanitize-text';
import { CHAT_MESSAGE_MAX_LENGTH } from '../chat.constants';
import { ChatTargetDto } from './chat-target.dto';

export class SendMessageDto extends ChatTargetDto {
  @ApiProperty({
    minLength: 1,
    maxLength: CHAT_MESSAGE_MAX_LENGTH,
    example: 'El 33 va lleno desde Plaça Espanya',
  })
  @SanitizeText()
  @IsString()
  @Length(1, CHAT_MESSAGE_MAX_LENGTH)
  content: string;
}
