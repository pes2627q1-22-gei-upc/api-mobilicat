import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

const SERVICE_TIME =
  'Service time: seconds since the start of the service day; can go past 86400';

/** A call of a trip at a stop, as in the timetable. */
export class StopTimeResponseDto {
  @Expose()
  @ApiProperty({ type: 'integer' })
  stopSequence: number;

  @Expose()
  @ApiProperty({ format: 'uuid' })
  stopId: string;

  @Expose()
  @ApiProperty({ type: 'integer', nullable: true, description: SERVICE_TIME })
  arrivalTime: number | null;

  @Expose()
  @ApiProperty({ type: 'integer', nullable: true, description: SERVICE_TIME })
  departureTime: number | null;

  @Expose()
  @ApiProperty({ type: String, nullable: true })
  stopHeadsign: string | null;
}
