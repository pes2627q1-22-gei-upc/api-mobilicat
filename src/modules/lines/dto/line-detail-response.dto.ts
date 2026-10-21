import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { LineDirectionResponseDto } from './line-direction-response.dto';
import { LineResponseDto } from './line-response.dto';

/** A line with its stops, in order, for each direction. */
export class LineDetailResponseDto extends LineResponseDto {
  @Expose()
  @Type(() => LineDirectionResponseDto)
  @ApiProperty({ type: () => [LineDirectionResponseDto] })
  directions: LineDirectionResponseDto[];
}
