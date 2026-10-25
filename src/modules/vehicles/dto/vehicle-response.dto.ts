import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { GeoPointDto } from '../../../common/dto/geo-point.dto';
import { VehicleStopStatus } from '../../realtime/enums/vehicle-stop-status.enum';

/** A live vehicle, as last reported by its realtime feed. */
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
    description: 'Null when the feed trip is not in the schedule',
  })
  tripId: string | null;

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
  @ApiProperty()
  updatedAt: Date;
}
