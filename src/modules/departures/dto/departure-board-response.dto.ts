import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { CoverageResponseDto } from './coverage-response.dto';
import { DepartureEventResponseDto } from './departure-event-response.dto';
import { TimeIntervalResponseDto } from './time-interval-response.dto';

/** Upcoming calls at a stop across lines and directions. */
export class DepartureBoardResponseDto {
  @Expose()
  @ApiProperty({ format: 'uuid' })
  agencyId: string;

  @Expose()
  @ApiProperty({ format: 'uuid' })
  stopId: string;

  @Expose()
  @ApiProperty()
  generatedAt: Date;

  @Expose()
  @ApiProperty({ example: 'Europe/Madrid', description: 'Agency time zone' })
  timezone: string;

  @Expose()
  @Type(() => TimeIntervalResponseDto)
  @ApiProperty({ type: TimeIntervalResponseDto })
  interval: TimeIntervalResponseDto;

  @Expose()
  @Type(() => CoverageResponseDto)
  @ApiProperty({ type: CoverageResponseDto })
  coverage: CoverageResponseDto;

  @Expose()
  @Type(() => DepartureEventResponseDto)
  @ApiProperty({ type: () => [DepartureEventResponseDto] })
  departures: DepartureEventResponseDto[];

  @Expose()
  @ApiProperty({ description: 'There are more calls in the window than limit' })
  truncated: boolean;

  @Expose()
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Send it as cursor to get the next page',
  })
  nextCursor: string | null;
}
