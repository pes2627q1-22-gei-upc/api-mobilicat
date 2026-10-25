import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { LineResponseDto } from '../../lines/dto/line-response.dto';
import { StopResponseDto } from '../../stops/dto/stop-response.dto';
import { LiveResponseDto } from './live-response.dto';

/** Live data plus every line and stop it references, to draw a map at once. */
export class LiveFullResponseDto extends LiveResponseDto {
  @Expose()
  @Type(() => LineResponseDto)
  @ApiProperty({ type: () => [LineResponseDto] })
  lines: LineResponseDto[];

  @Expose()
  @Type(() => StopResponseDto)
  @ApiProperty({ type: () => [StopResponseDto] })
  stops: StopResponseDto[];
}
