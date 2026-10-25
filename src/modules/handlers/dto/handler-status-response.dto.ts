import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

export class HandlerStatusResponseDto {
  @Expose()
  @ApiProperty({ description: 'Has data newer than its staleAfterSeconds' })
  ready: boolean;

  @Expose()
  @ApiProperty({ description: 'Its worker is running' })
  alive: boolean;

  @Expose()
  @ApiProperty({ type: Date, nullable: true })
  lastSuccessAt: Date | null;

  @Expose()
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Seconds since lastSuccessAt',
  })
  ageSeconds: number | null;

  @Expose()
  @ApiProperty({ type: 'integer' })
  consecutiveFailures: number;

  @Expose()
  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'integer' },
    description: 'Items loaded in the last run, e.g. { "vehicles": 120 }',
  })
  counts: Record<string, number>;
}
