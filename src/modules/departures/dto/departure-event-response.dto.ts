import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { ExpectedDelayResponseDto } from '../../delays/dto/expected-delay-response.dto';
import { DepartureStatus } from '../enums/departure-status.enum';
import { TimeSource } from '../enums/time-source.enum';

/**
 * A call of a trip at a stop on one service date. Times are ISO 8601 in UTC,
 * computed from the service times with the agency time zone.
 */
export class DepartureEventResponseDto {
  @Expose()
  @ApiProperty({ description: 'Id of this call: journeyId + stopSequence' })
  id: string;

  @Expose()
  @ApiProperty()
  journeyId: string;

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
  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'stop_headsign, or else trip_headsign, or else the last stop of the trip',
  })
  headsign: string | null;

  @Expose()
  @ApiProperty({ format: 'uuid' })
  stopId: string;

  @Expose()
  @ApiProperty({ description: 'stop_id in the GTFS feed' })
  stopSourceId: string;

  @Expose()
  @ApiProperty({ type: 'integer' })
  stopSequence: number;

  @Expose()
  @ApiProperty({ type: Date, nullable: true })
  scheduledArrival: Date | null;

  @Expose()
  @ApiProperty({ type: Date, nullable: true })
  scheduledDeparture: Date | null;

  @Expose()
  @ApiProperty({ type: Date, nullable: true })
  realtimeArrival: Date | null;

  @Expose()
  @ApiProperty({ type: Date, nullable: true })
  realtimeDeparture: Date | null;

  @Expose()
  @ApiProperty({
    type: Date,
    nullable: true,
    description: 'Best known time: realtime if there is any, else scheduled',
  })
  effectiveTime: Date | null;

  @Expose()
  @ApiProperty({ enum: TimeSource, enumName: 'TimeSource' })
  timeSource: TimeSource;

  @Expose()
  @ApiProperty({ enum: DepartureStatus, enumName: 'DepartureStatus' })
  status: DepartureStatus;

  @Expose()
  @ApiProperty({ type: [String], description: 'Live vehicles running it' })
  vehicleIds: string[];

  @Expose()
  @ApiProperty({ type: Date, nullable: true })
  predictionUpdatedAt: Date | null;

  @Expose()
  @Type(() => ExpectedDelayResponseDto)
  @ApiProperty({
    type: ExpectedDelayResponseDto,
    nullable: true,
    description:
      'Usual delay of the line at this stop, only for departures ' +
      'without realtime. Null when there are too few past departures to tell. ' +
      'The times do not include it',
  })
  expectedDelay: ExpectedDelayResponseDto | null;
}
