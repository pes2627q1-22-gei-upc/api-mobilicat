import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { NearbyQueryDto } from '../../../common/dto/nearby-query.dto';

export const MAX_SUMMARY_STOPS = 10;
export const DEFAULT_NEARBY_STOPS = 5;
export const DEFAULT_DEPARTURES_PER_LINE = 3;
export const MAX_DEPARTURES_PER_LINE = 5;

// stops=a,b and stops=a&stops=b both become ['a', 'b']
const toList = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' || Array.isArray(value)
    ? [value]
        .flat()
        .flatMap((item) => String(item).split(','))
        .map((item) => item.trim())
        .filter((item) => item !== '')
    : value;

/** Either lat and lon (nearby stops) or stops (e.g. the favourites). */
export class DeparturesSummaryQueryDto extends NearbyQueryDto {
  @ApiPropertyOptional({
    type: [String],
    format: 'uuid',
    maxItems: MAX_SUMMARY_STOPS,
    description:
      'Stop ids (stopId of /stops), comma separated, e.g. the favourite ' +
      'stops. Instead of lat and lon',
    example: 'a1b2c3d4-0000-4000-8000-000000000001',
  })
  @IsOptional()
  @Transform(toList)
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(MAX_SUMMARY_STOPS)
  @IsUUID('all', { each: true })
  stops?: string[];

  @ApiPropertyOptional({
    minimum: 1,
    maximum: MAX_SUMMARY_STOPS,
    default: DEFAULT_NEARBY_STOPS,
    description: 'With lat and lon: how many stops, nearest first',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_SUMMARY_STOPS)
  maxStops: number = DEFAULT_NEARBY_STOPS;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: MAX_DEPARTURES_PER_LINE,
    default: DEFAULT_DEPARTURES_PER_LINE,
    description: 'Next departures of each line at each stop',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_DEPARTURES_PER_LINE)
  departuresPerLine: number = DEFAULT_DEPARTURES_PER_LINE;
}
