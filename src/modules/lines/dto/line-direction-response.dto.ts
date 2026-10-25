import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { StopResponseDto } from '../../stops/dto/stop-response.dto';

/** One direction of a line, taken from a representative trip. */
export class LineDirectionResponseDto {
  @Expose()
  @ApiProperty({
    type: Boolean,
    nullable: true,
    description: 'GTFS direction_id: false = 0, true = 1',
  })
  directionId: boolean | null;

  @Expose()
  @ApiProperty({ type: String, nullable: true })
  tripHeadsign: string | null;

  @Expose()
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  shapeId: string | null;

  @Expose()
  @Type(() => StopResponseDto)
  @ApiProperty({
    type: () => [StopResponseDto],
    description: 'Stops in travel order',
  })
  stops: StopResponseDto[];
}
