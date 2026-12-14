import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { GeoPointDto } from '../../../common/dto/geo-point.dto';
import { StationStatusResponseDto } from './station-status-response.dto';

/** Links to rent at the station from the operator's app. */
export class RentalUrisDto {
  @Expose()
  @ApiProperty({ type: String, nullable: true })
  android: string | null;

  @Expose()
  @ApiProperty({ type: String, nullable: true })
  ios: string | null;

  @Expose()
  @ApiProperty({ type: String, nullable: true })
  web: string | null;
}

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
  @Type(() => RentalUrisDto)
  @ApiProperty({
    type: RentalUrisDto,
    nullable: true,
    description: "Deep links into the operator's app, if its feed gives them",
  })
  rentalUris: RentalUrisDto | null;

  @Expose()
  @Type(() => StationStatusResponseDto)
  @ApiProperty({
    type: StationStatusResponseDto,
    nullable: true,
    description:
      'Null when there is no live data for the station (OTP is down or the ' +
      'station does not report)',
  })
  status: StationStatusResponseDto | null;

  @Expose()
  @ApiPropertyOptional({
    description: 'Meters to the requested point; only with lat and lon',
  })
  distance?: number;
}
