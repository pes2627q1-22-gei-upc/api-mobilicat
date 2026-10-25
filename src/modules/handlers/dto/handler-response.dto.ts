import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { HandlerKind } from '../enums/handler-kind.enum';

/** A data integration ("handler") and the agencies it feeds. */
export class HandlerResponseDto {
  @Expose()
  @ApiProperty({ example: 'rodalies-gtfs-rt' })
  handlerId: string;

  @Expose()
  @ApiProperty({ enum: HandlerKind, enumName: 'HandlerKind' })
  kind: HandlerKind;

  @Expose()
  @ApiProperty({
    type: 'array',
    items: { type: 'string', format: 'uuid' },
    description: 'Agencies whose data it loads',
  })
  agencyIds: string[];

  @Expose()
  @ApiProperty({ type: 'integer', description: 'Seconds between refreshes' })
  refreshSeconds: number;
}
