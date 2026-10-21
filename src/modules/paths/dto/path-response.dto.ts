import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { GeoLineStringDto } from '../../../common/dto/geo-line-string.dto';

/** The geometry a trip follows on the map (a GTFS shape). */
export class PathResponseDto {
  @Expose()
  @ApiProperty({ format: 'uuid' })
  shapeId: string;

  @Expose()
  @ApiProperty({ format: 'uuid' })
  agencyId: string;

  @Expose()
  @ApiProperty({ description: 'shape_id in the GTFS feed' })
  sourceId: string;

  @Expose()
  @Type(() => GeoLineStringDto)
  @ApiProperty({ type: GeoLineStringDto })
  geom: GeoLineStringDto;
}
