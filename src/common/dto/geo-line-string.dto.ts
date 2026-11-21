import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

/**
 * GeoJSON LineString in WGS 84, as TypeORM returns
 * `geography(LineString, 4326)`.
 */
export class GeoLineStringDto {
  @Expose()
  @ApiProperty({
    enum: ['LineString'],
    description: 'Always `LineString` (GeoJSON geometry type)',
  })
  type: 'LineString';

  @Expose()
  @ApiProperty({
    type: 'array',
    items: {
      type: 'array',
      items: { type: 'number' },
      minItems: 2,
      maxItems: 2,
    },
    description: '[longitude, latitude] positions, in order',
  })
  coordinates: [number, number][];
}
