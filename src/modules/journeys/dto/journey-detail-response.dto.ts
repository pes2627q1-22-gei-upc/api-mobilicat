import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { DepartureEventResponseDto } from '../../departures/dto/departure-event-response.dto';
import { DepartureStatus } from '../../departures/enums/departure-status.enum';

/** A trip on one service date (a journey) with all its calls. */
export class JourneyDetailResponseDto {
  @Expose()
  @ApiProperty()
  journeyId: string;

  @Expose()
  @ApiProperty({ format: 'uuid' })
  agencyId: string;

  @Expose()
  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Null while trips are not synced from OTP; see tripSourceId',
  })
  tripId: string | null;

  @Expose()
  @ApiProperty({ description: 'trip_id in the GTFS feed' })
  tripSourceId: string;

  @Expose()
  @ApiProperty({ format: 'date', example: '2026-10-21' })
  serviceDate: string;

  @Expose()
  @ApiProperty({ format: 'uuid' })
  routeId: string;

  @Expose()
  @ApiProperty({ type: Boolean, nullable: true })
  directionId: boolean | null;

  @Expose()
  @ApiProperty({ type: String, nullable: true })
  tripHeadsign: string | null;

  @Expose()
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  shapeId: string | null;

  @Expose()
  @ApiProperty({
    enum: DepartureStatus,
    enumName: 'DepartureStatus',
    description: 'SCHEDULED or CANCELLED for the whole trip',
  })
  status: DepartureStatus;

  @Expose()
  @ApiProperty({ type: [String], description: 'Live vehicles running it' })
  vehicleIds: string[];

  @Expose()
  @ApiProperty({
    type: Date,
    nullable: true,
    description: 'Last realtime update of the trip',
  })
  predictionUpdatedAt: Date | null;

  @Expose()
  @Type(() => DepartureEventResponseDto)
  @ApiProperty({ type: () => [DepartureEventResponseDto] })
  stops: DepartureEventResponseDto[];
}
