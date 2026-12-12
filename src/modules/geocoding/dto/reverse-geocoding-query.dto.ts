import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsLatitude, IsLongitude, Max, Min } from 'class-validator';
import { IsInServiceArea } from '../../../common/validation/service-area';
import type { GeocodingResultType } from '../enums/geocoding-result-type.enum';
import { GeocodingTypesProperty } from './geocoding-types.property';

// Initial limits, kept here so they are easy to change
export const REVERSE_DEFAULT_LIMIT = 1;
export const REVERSE_MAX_LIMIT = 5;
export const REVERSE_DEFAULT_RADIUS = 1000;
export const REVERSE_MAX_RADIUS = 1000;

export class ReverseGeocodingQueryDto {
  @ApiProperty({ minimum: -90, maximum: 90, example: 41.4036 })
  @Type(() => Number)
  @IsLatitude()
  @IsInServiceArea('lon')
  lat: number;

  @ApiProperty({ minimum: -180, maximum: 180, example: 2.1744 })
  @Type(() => Number)
  @IsLongitude()
  lon: number;

  @ApiPropertyOptional({
    description: 'Meters around the point to look in',
    type: 'integer',
    minimum: 1,
    maximum: REVERSE_MAX_RADIUS,
    default: REVERSE_DEFAULT_RADIUS,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(REVERSE_MAX_RADIUS)
  radius: number = REVERSE_DEFAULT_RADIUS;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: REVERSE_MAX_LIMIT,
    default: REVERSE_DEFAULT_LIMIT,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(REVERSE_MAX_LIMIT)
  limit: number = REVERSE_DEFAULT_LIMIT;

  @GeocodingTypesProperty()
  types?: GeocodingResultType[];
}
