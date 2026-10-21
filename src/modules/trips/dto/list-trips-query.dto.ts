import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsISO8601, IsOptional, IsUUID, Matches } from 'class-validator';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// The trips table holds the whole feed, for every date: a list of trips is
// always bound to one service date.
export class ListTripsQueryDto {
  @ApiPropertyOptional({
    format: 'date',
    example: '2026-10-21',
    description: 'Service date. Defaults to today in the agency time zone',
  })
  @IsOptional()
  @Matches(DATE_PATTERN, { message: 'date must be a date like 2026-10-21' })
  @IsISO8601({ strict: true })
  date?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Only this line' })
  @IsOptional()
  @IsUUID()
  routeId?: string;
}
