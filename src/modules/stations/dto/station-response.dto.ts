import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { GeoPointDto } from '../../../common/dto/geo-point.dto';
import { StationStatusResponseDto } from './station-status-response.dto';

/**
 * A bike sharing docking station with its latest status. Its id is the
 * location_id it shares with locations.
 */
export class StationResponseDto {
  @Expose()
  @ApiProperty({ format: 'uuid', description: 'location_id of the station' })
  stationId: string;

  @Expose()
  @ApiProperty({ format: 'uuid' })
  agencyId: string;

  @Expose()
  @ApiProperty({ description: 'station_id in the GBFS feed' })
  sourceId: string;

  @Expose()
  @ApiProperty()
  name: string;

  @Expose()
  @ApiProperty({ type: String, nullable: true })
  shortName: string | null;

  @Expose()
  @ApiProperty({ type: 'integer', nullable: true })
  capacity: number | null;

  @Expose()
  @ApiProperty()
  isChargingStation: boolean;

  @Expose()
  @Type(() => GeoPointDto)
  @ApiProperty({ type: GeoPointDto })
  geom: GeoPointDto;

  @Expose()
  @Type(() => StationStatusResponseDto)
  @ApiProperty({
    type: StationStatusResponseDto,
    nullable: true,
    description: 'Null until the station reports for the first time',
  })
  status: StationStatusResponseDto | null;
}
