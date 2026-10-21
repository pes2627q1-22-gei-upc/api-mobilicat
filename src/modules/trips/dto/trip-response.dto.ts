import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

/** Summary of a trip: one run of a line on the days of its service. */
export class TripResponseDto {
  @Expose()
  @ApiProperty({ format: 'uuid' })
  tripId: string;

  @Expose()
  @ApiProperty({ format: 'uuid' })
  agencyId: string;

  @Expose()
  @ApiProperty({ description: 'trip_id in the GTFS feed' })
  sourceId: string;

  @Expose()
  @ApiProperty({ format: 'uuid' })
  routeId: string;

  @Expose()
  @ApiProperty({ format: 'uuid' })
  serviceId: string;

  @Expose()
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  shapeId: string | null;

  @Expose()
  @ApiProperty({ type: String, nullable: true })
  tripHeadsign: string | null;

  @Expose()
  @ApiProperty({ type: String, nullable: true })
  tripShortName: string | null;

  @Expose()
  @ApiProperty({
    type: Boolean,
    nullable: true,
    description: 'GTFS direction_id: false = 0, true = 1',
  })
  directionId: boolean | null;

  @Expose()
  @ApiProperty({ type: Boolean, nullable: true })
  isWheelchairAccessible: boolean | null;

  @Expose()
  @ApiProperty({ type: Boolean, nullable: true })
  bikesAllowed: boolean | null;
}
