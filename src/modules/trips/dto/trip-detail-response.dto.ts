import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { StopTimeResponseDto } from './stop-time-response.dto';
import { TripResponseDto } from './trip-response.dto';

/** A trip with its calls in order. */
export class TripDetailResponseDto extends TripResponseDto {
  @Expose()
  @Type(() => StopTimeResponseDto)
  @ApiProperty({ type: () => [StopTimeResponseDto] })
  stopTimes: StopTimeResponseDto[];
}
