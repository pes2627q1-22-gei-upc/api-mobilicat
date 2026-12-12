import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { GeoPointDto } from '../../../common/dto/geo-point.dto';

export class FavouriteLocationResponseDto {
  @Expose()
  @ApiProperty({
    format: 'uuid',
    description: 'Id of the favourite, used in PATCH and DELETE',
  })
  favouriteLocationId: string;

  @Expose()
  @ApiProperty({ description: 'Name (tag) the user gave it' })
  name: string;

  @Expose()
  @ApiProperty({ type: 'integer', description: 'Color as 0xRRGGBBAA' })
  color: number;

  @Expose()
  @Type(() => GeoPointDto)
  @ApiProperty({ type: GeoPointDto })
  geom: GeoPointDto;
}
