import { ApiExtraModels, ApiProperty, getSchemaPath } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { HandlerStatusResponseDto } from '../../handlers/dto/handler-status-response.dto';

/** Overall readiness and the status of every handler. */
@ApiExtraModels(HandlerStatusResponseDto)
export class StatusResponseDto {
  @Expose()
  @ApiProperty({ enum: ['ready', 'not_ready'] })
  status: 'ready' | 'not_ready';

  @Expose()
  @ApiProperty({
    type: 'object',
    additionalProperties: { $ref: getSchemaPath(HandlerStatusResponseDto) },
    description: 'Keyed by handlerId',
  })
  handlers: Record<string, HandlerStatusResponseDto>;
}
