import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { GeoLineStringDto } from '../../../common/dto/geo-line-string.dto';

export class LineGeometryPropertiesDto {
  @Expose()
  @ApiProperty({
    type: Boolean,
    nullable: true,
    description: 'GTFS direction_id: false = 0, true = 1',
  })
  directionId: boolean | null;

  @Expose()
  @ApiProperty({ type: String, nullable: true, example: 'Av. Tibidabo' })
  tripHeadsign: string | null;

  @Expose()
  @ApiProperty({
    description:
      'true when the route planner has no path for this direction and the ' +
      'line joins its stops in order with straight segments',
  })
  approximate: boolean;
}

export class LineGeometryFeatureDto {
  @Expose()
  @ApiProperty({ enum: ['Feature'] })
  type: 'Feature';

  @Expose()
  @Type(() => GeoLineStringDto)
  @ApiProperty({ type: GeoLineStringDto })
  geometry: GeoLineStringDto;

  @Expose()
  @Type(() => LineGeometryPropertiesDto)
  @ApiProperty({ type: LineGeometryPropertiesDto })
  properties: LineGeometryPropertiesDto;
}

export class LineGeometryResponseDto {
  @Expose()
  @ApiProperty({ enum: ['FeatureCollection'] })
  type: 'FeatureCollection';

  @Expose()
  @Type(() => LineGeometryFeatureDto)
  @ApiProperty({
    type: () => [LineGeometryFeatureDto],
    description:
      'One feature per direction, in the same order as `directions` in ' +
      '`GET /lines/{agencyId}/{routeId}`. Empty when the route planner ' +
      'does not know the line',
  })
  features: LineGeometryFeatureDto[];
}
