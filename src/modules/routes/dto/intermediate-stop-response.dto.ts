import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { GeoPointDto } from '../../../common/dto/geo-point.dto';

/** A stop the vehicle calls at between the boarding and the alighting stop. */
export class IntermediateStopResponseDto {
  @Expose()
  @ApiProperty({
    format: 'uuid',
    description: 'Id of the stop in `/stops`',
  })
  stopId: string;

  @Expose()
  @ApiProperty({ example: 'Diagonal', description: 'Name of the stop' })
  name: string;

  @Expose()
  @Type(() => GeoPointDto)
  @ApiProperty({
    type: GeoPointDto,
    description: 'Location of the stop, as GeoJSON `[longitude, latitude]`',
  })
  point: GeoPointDto;

  @Expose()
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    example: 6,
    description:
      'GTFS `stop_sequence` of the call in the trip. It lies strictly ' +
      'between `fromStopSequence` and `toStopSequence` of the stretch, and ' +
      'the list is ordered by it. Not necessarily consecutive',
  })
  stopSequence: number;
}
