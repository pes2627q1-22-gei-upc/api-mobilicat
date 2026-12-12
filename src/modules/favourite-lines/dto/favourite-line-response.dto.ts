import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { LineResponseDto } from '../../lines/dto/line-response.dto';

export class FavouriteLineResponseDto {
  @Expose()
  @ApiProperty({
    format: 'uuid',
    description: 'routeId of the line, the id of the favourite in the paths',
  })
  routeId: string;

  @Expose()
  @ApiProperty({
    description: 'Name the user gave it, or the name of the line by default',
  })
  name: string;

  @Expose()
  @ApiProperty({
    type: 'integer',
    description: 'Color as 0xRRGGBBAA, or the color of the line by default',
  })
  color: number;

  @Expose()
  @Type(() => LineResponseDto)
  @ApiProperty({ type: LineResponseDto })
  line: LineResponseDto;
}
