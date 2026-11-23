import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { GeoPointDto } from '../../../common/dto/geo-point.dto';
import { TStretchMode } from '../../../database/enums';

export class StretchPlaceDto {
  @Expose()
  @ApiProperty({ format: 'uuid' })
  locationId: string;

  @Expose()
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Stop name, or null for a plain point',
  })
  name: string | null;

  @Expose()
  @Type(() => GeoPointDto)
  @ApiProperty({ type: GeoPointDto })
  geom: GeoPointDto;
}

export class StretchResponseDto {
  @Expose()
  @ApiProperty({ type: 'integer', description: 'Position in the route' })
  sequence: number;

  @Expose()
  @ApiProperty({ enum: TStretchMode, enumName: 'TStretchMode' })
  mode: TStretchMode;

  @Expose()
  @ApiProperty({ example: '08:05:00' })
  startTime: string;

  @Expose()
  @ApiProperty({ example: '08:20:00' })
  endTime: string;

  @Expose()
  @ApiProperty({ type: 'integer', description: 'Seconds' })
  medianTime: number;

  @Expose()
  @ApiProperty({ minimum: 0, maximum: 1 })
  fiability: number;

  @Expose()
  @Type(() => StretchPlaceDto)
  @ApiProperty({ type: StretchPlaceDto })
  from: StretchPlaceDto;

  @Expose()
  @Type(() => StretchPlaceDto)
  @ApiProperty({ type: StretchPlaceDto })
  to: StretchPlaceDto;

  @Expose()
  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Trip, for public transport stretches only',
  })
  tripId: string | null;
}
