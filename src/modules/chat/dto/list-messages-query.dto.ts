import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { CanonicalUuid } from '../../../common/validation/canonical-uuid';
import {
  CHAT_PAGE_DEFAULT_LIMIT,
  CHAT_PAGE_MAX_LIMIT,
} from '../chat.constants';
import { ChatTargetDto } from './chat-target.dto';

export class ListMessagesQueryDto extends ChatTargetDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'nextCursor of the previous page, to load older messages. Without it, ' +
      'the latest ones',
  })
  @IsOptional()
  @CanonicalUuid()
  @IsUUID()
  before?: string;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: CHAT_PAGE_MAX_LIMIT,
    default: CHAT_PAGE_DEFAULT_LIMIT,
    description: 'Most messages in the page',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(CHAT_PAGE_MAX_LIMIT)
  limit: number = CHAT_PAGE_DEFAULT_LIMIT;
}
