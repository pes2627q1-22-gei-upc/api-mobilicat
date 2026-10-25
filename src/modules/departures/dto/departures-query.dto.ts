import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const DEFAULT_WINDOW_MINUTES = 120;
export const MAX_WINDOW_MINUTES = 1440;
export const DEFAULT_DEPARTURES_LIMIT = 50;
export const MAX_DEPARTURES_LIMIT = 200;
export const MAX_CURSOR_LENGTH = 4096;

const UTC_OFFSET_PATTERN = /(Z|[+-]\d{2}:?\d{2})$/;

// Query values arrive as strings: only "true" and "false" become booleans,
// anything else is left for @IsBoolean to reject
const toBoolean = ({ value }: TransformFnParams): unknown =>
  value === 'true' ? true : value === 'false' ? false : value;

export class DeparturesQueryDto {
  /** Checked in the service: no further than 24 h from now. */
  @ApiPropertyOptional({
    format: 'date-time',
    example: '2026-10-21T08:00:00+02:00',
    description:
      'Start of the board, with a UTC offset (send + as %2B) and within the ' +
      'next 24 h. Defaults to now',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(UTC_OFFSET_PATTERN, { message: 'at must include a UTC offset' })
  at?: string;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: MAX_WINDOW_MINUTES,
    default: DEFAULT_WINDOW_MINUTES,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_WINDOW_MINUTES)
  windowMinutes: number = DEFAULT_WINDOW_MINUTES;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: MAX_DEPARTURES_LIMIT,
    default: DEFAULT_DEPARTURES_LIMIT,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_DEPARTURES_LIMIT)
  limit: number = DEFAULT_DEPARTURES_LIMIT;

  @ApiPropertyOptional({ format: 'uuid', description: 'Only this line' })
  @IsOptional()
  @IsUUID()
  routeId?: string;

  @ApiPropertyOptional({
    description: 'Only this direction (GTFS direction_id: false = 0, true = 1)',
  })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  directionId?: boolean;

  @ApiPropertyOptional({
    maxLength: MAX_CURSOR_LENGTH,
    description:
      'nextCursor of the previous page. Keep the other filters unchanged',
  })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_CURSOR_LENGTH)
  cursor?: string;
}
