import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { GeoPointDto } from '../../../common/dto/geo-point.dto';
import { VehicleStopStatus } from '../../realtime/enums/vehicle-stop-status.enum';

/** A live vehicle, as last reported by its realtime feed, or estimated. */
export class VehicleResponseDto {
  @Expose()
  @ApiProperty({ description: 'Id in the realtime feed' })
  vehicleId: string;

  @Expose()
  @ApiProperty({ format: 'uuid' })
  agencyId: string;

  @Expose()
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Label shown to passengers, e.g. a fleet number',
  })
  label: string | null;

  @Expose()
  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Null while trips are not synced from OTP; see tripSourceId',
  })
  tripId: string | null;

  @Expose()
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'trip_id in the GTFS feed; null when the feed gives no trip',
  })
  tripSourceId: string | null;

  @Expose()
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  routeId: string | null;

  @Expose()
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Dated trip being run; see /journeys',
  })
  journeyId: string | null;

  @Expose()
  @ApiProperty({ type: Boolean, nullable: true })
  directionId: boolean | null;

  @Expose()
  @Type(() => GeoPointDto)
  @ApiProperty({ type: GeoPointDto })
  position: GeoPointDto;

  @Expose()
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Degrees clockwise from north',
  })
  bearing: number | null;

  @Expose()
  @ApiProperty({ type: Number, nullable: true, description: 'm/s' })
  speed: number | null;

  @Expose()
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  currentStopId: string | null;

  @Expose()
  @ApiProperty({
    enum: VehicleStopStatus,
    enumName: 'VehicleStopStatus',
    nullable: true,
  })
  currentStatus: VehicleStopStatus | null;

  @Expose()
  @ApiProperty({
    description:
      'True when the operator gives no positions (TRAM) and this one is ' +
      'worked out from the predicted arrivals of the vehicle',
  })
  estimated: boolean;

  @Expose()
  @ApiProperty()
  updatedAt: Date;
}
