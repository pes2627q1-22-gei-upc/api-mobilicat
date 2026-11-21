import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

/** GeoJSON Point in WGS 84, as TypeORM returns `geography(Point, 4326)`. */
export class GeoPointDto {
  @Expose()
  @ApiProperty({
    enum: ['Point'],
    description: 'Always `Point` (GeoJSON geometry type)',
  })
  type: 'Point';

  @Expose()
  @ApiProperty({
    type: [Number],
    minItems: 2,
    maxItems: 2,
    description: '[longitude, latitude]',
    example: [2.1734, 41.3851],
  })
  coordinates: [number, number];
}
