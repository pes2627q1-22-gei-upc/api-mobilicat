import { ApiProperty } from '@nestjs/swagger';
import { TArrivalReportStatus } from '../../../database/enums';

/** A report, with the call it was tied to. */
export class ArrivalReportResponseDto {
  @ApiProperty({ format: 'uuid' })
  reportId: string;

  @ApiProperty({ format: 'uuid' })
  routeId: string;

  @ApiProperty({ format: 'uuid' })
  stopId: string;

  @ApiProperty({ description: 'trip_id of the matched trip in the GTFS feed' })
  tripSourceId: string;

  @ApiProperty({ format: 'date', example: '2026-12-13' })
  serviceDate: string;

  @ApiProperty({ type: 'integer', description: 'GTFS stop_sequence' })
  stopSequence: number;

  @ApiProperty({ type: String, nullable: true, example: 'Igualada' })
  headsign: string | null;

  @ApiProperty({ type: Date })
  scheduledArrival: Date;

  @ApiProperty({ type: Date, description: 'When the API got the report' })
  observedAt: Date;

  @ApiProperty({
    type: 'integer',
    description: 'observedAt − scheduledArrival, in seconds (negative: early)',
  })
  delaySeconds: number;

  @ApiProperty({
    description:
      'Another vehicle of the line was expected about as close: the report ' +
      'may be about that one',
  })
  isAmbiguous: boolean;

  @ApiProperty({
    enum: TArrivalReportStatus,
    enumName: 'TArrivalReportStatus',
    description:
      'PUBLISHED once the call has enough reports to reach OTP (within ' +
      '~1 min), PENDING until then',
  })
  status: TArrivalReportStatus;
}
