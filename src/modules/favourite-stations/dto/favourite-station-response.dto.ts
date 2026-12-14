import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { GeoPointDto } from '../../../common/dto/geo-point.dto';
import { StationType } from '../enums/station-type.enum';

export class FavouriteStationResponseDto {
  @Expose()
  @ApiProperty({
    format: 'uuid',
    description: 'Id of the stop or of the docking station',
  })
  stationId: string;

  @Expose()
  @ApiProperty({ enum: StationType, enumName: 'StationType' })
  type: StationType;

  @Expose()
  @ApiProperty({ description: 'Name the user gave it' })
  name: string;

  @Expose()
  @ApiProperty({ type: 'integer', description: 'Color as 0xRRGGBBAA' })
  color: number;

  @Expose()
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Real name of the stop or station',
  })
  stationName: string | null;

  @Expose()
  @ApiProperty({ format: 'uuid' })
  agencyId: string;

  @Expose()
  @Type(() => GeoPointDto)
  @ApiProperty({ type: GeoPointDto })
  geom: GeoPointDto;
}
