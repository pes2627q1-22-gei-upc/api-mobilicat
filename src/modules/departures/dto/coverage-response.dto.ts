import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { CoverageStatus } from '../enums/coverage-status.enum';
import { RealtimeStatus } from '../enums/realtime-status.enum';

/** Data behind a board, to tell "no service" apart from missing data. */
export class CoverageResponseDto {
  @Expose()
  @ApiProperty({ enum: CoverageStatus, enumName: 'CoverageStatus' })
  status: CoverageStatus;

  @Expose()
  @ApiProperty({ description: 'Timetables cover the whole requested window' })
  complete: boolean;

  @Expose()
  @ApiProperty({
    type: Date,
    nullable: true,
    description: 'Start of the part of the window covered by timetables',
  })
  from: Date | null;

  @Expose()
  @ApiProperty({
    type: Date,
    nullable: true,
    description: 'End of the part of the window covered by timetables',
  })
  until: Date | null;

  @Expose()
  @ApiProperty({
    type: Date,
    nullable: true,
    description: 'Last timetable import',
  })
  scheduleUpdatedAt: Date | null;

  @Expose()
  @ApiProperty({ enum: RealtimeStatus, enumName: 'RealtimeStatus' })
  realtimeStatus: RealtimeStatus;

  @Expose()
  @ApiProperty({ type: Date, nullable: true })
  realtimeUpdatedAt: Date | null;
}
