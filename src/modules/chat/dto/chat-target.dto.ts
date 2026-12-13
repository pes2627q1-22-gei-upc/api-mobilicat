import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';
import { CanonicalUuid } from '../../../common/validation/canonical-uuid';

/** The chat a request is about: the one of a line (stops have none). */
export class ChatTargetDto {
  @ApiProperty({
    format: 'uuid',
    description: 'routeId of the line, as /lines returns it',
  })
  @CanonicalUuid()
  @IsUUID()
  routeId: string;
}
