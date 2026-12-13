import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsISO8601, IsOptional, Matches } from 'class-validator';

const UTC_OFFSET_PATTERN = /(Z|[+-]\d{2}:?\d{2})$/;

export class DelayQueryDto {
  @ApiPropertyOptional({
    format: 'date-time',
    example: '2026-12-14T08:30:00+01:00',
    description:
      'Scheduled departure, with a UTC offset (send + as %2B). Defaults to now',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(UTC_OFFSET_PATTERN, { message: 'at must include a UTC offset' })
  at?: string;
}
