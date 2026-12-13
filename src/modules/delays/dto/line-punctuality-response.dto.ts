import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';

export class PunctualityDayResponseDto {
  @Expose()
  @ApiProperty({
    type: 'integer',
    minimum: 1,
    maximum: 7,
    description: '1 (Monday) to 7 (Sunday)',
  })
  weekday: number;

  @Expose()
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    maximum: 100,
    example: 92,
    description:
      'Percentage of departures on time: from 2 minutes early to 5 late',
  })
  onTimePercentage: number;

  @Expose()
  @ApiProperty({
    type: 'integer',
    example: 840,
    description: 'How many past departures it comes from',
  })
  sampleSize: number;
}

/** How often a line is on time, at all its stops. */
export class LinePunctualityResponseDto {
  @Expose()
  @ApiProperty({ format: 'uuid' })
  agencyId: string;

  @Expose()
  @ApiProperty({ format: 'uuid' })
  routeId: string;

  @Expose()
  @Type(() => PunctualityDayResponseDto)
  @ApiProperty({
    type: PunctualityDayResponseDto,
    isArray: true,
    description:
      'From Monday to Sunday, without the days with too few past departures',
  })
  days: PunctualityDayResponseDto[];
}
