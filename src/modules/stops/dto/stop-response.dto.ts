import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { GeoPointDto } from '../../../common/dto/geo-point.dto';

/** Summary of a stop. Its id is the location_id it shares with locations. */
export class StopResponseDto {
  @Expose()
  @ApiProperty({ format: 'uuid', description: 'location_id of the stop' })
  stopId: string;

  @Expose()
  @ApiProperty({ format: 'uuid' })
  agencyId: string;

  @Expose()
  @ApiProperty({ description: 'stop_id in the GTFS feed' })
  sourceId: string;

  @Expose()
  @ApiProperty({ type: String, nullable: true })
  stopCode: string | null;

  @Expose()
  @ApiProperty({ type: String, nullable: true })
  stopName: string | null;

  @Expose()
  @ApiProperty({ type: String, nullable: true })
  stopDesc: string | null;

  @Expose()
  @ApiProperty({ type: Boolean, nullable: true })
  isWheelchairBoarding: boolean | null;

  @Expose()
  @Type(() => GeoPointDto)
  @ApiProperty({ type: GeoPointDto })
  geom: GeoPointDto;

  @Expose()
  @ApiPropertyOptional({
    description: 'Meters to the requested point; only with lat and lon',
  })
  distance?: number;
}
