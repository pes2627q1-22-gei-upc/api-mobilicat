import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsLatitude,
  IsLongitude,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

// Initial limits, kept here so they are easy to change
export const NEARBY_DEFAULT_RADIUS = 500;
export const NEARBY_MAX_RADIUS = 5000;

// lat and lon go together: as soon as one is sent, both are validated
const hasPoint = (query: NearbyQueryDto): boolean =>
  query.lat !== undefined || query.lon !== undefined;

/**
 * Optional "near a point" filter for lists of locations. With lat and lon,
 * only the locations within `radius` meters are returned, nearest first
 * (ST_DWithin on the GiST index of locations.geom). Without them, `radius`
 * is ignored.
 */
export class NearbyQueryDto {
  @ApiPropertyOptional({ minimum: -90, maximum: 90, example: 41.3851 })
  @ValidateIf(hasPoint)
  @Type(() => Number)
  @IsLatitude()
  lat?: number;

  @ApiPropertyOptional({ minimum: -180, maximum: 180, example: 2.1734 })
  @ValidateIf(hasPoint)
  @Type(() => Number)
  @IsLongitude()
  lon?: number;

  @ApiPropertyOptional({
    description: 'Meters',
    minimum: 1,
    maximum: NEARBY_MAX_RADIUS,
    default: NEARBY_DEFAULT_RADIUS,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(NEARBY_MAX_RADIUS)
  radius: number = NEARBY_DEFAULT_RADIUS;
}
