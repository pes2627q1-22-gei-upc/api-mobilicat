import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { LineResponseDto } from '../../lines/dto/line-response.dto';
import { StopResponseDto } from './stop-response.dto';

/** A stop with the lines that call at it. */
export class StopDetailResponseDto extends StopResponseDto {
  @Expose()
  @Type(() => LineResponseDto)
  @ApiProperty({ type: () => [LineResponseDto] })
  lines: LineResponseDto[];
}
