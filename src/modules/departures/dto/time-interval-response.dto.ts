import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

/** Time window of a departure board. */
export class TimeIntervalResponseDto {
  @Expose()
  @ApiProperty()
  from: Date;

  @Expose()
  @ApiProperty()
  until: Date;
}
