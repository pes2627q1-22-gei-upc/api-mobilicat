import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { GeoPointDto } from '../../../common/dto/geo-point.dto';
import { TPlace, TStretchMode } from '../../../database/enums';

export class StretchPlaceDto {
  @Expose()
  @ApiProperty({
    enum: TPlace,
    enumName: 'TPlace',
    description: 'What the place is; LOCATION for a plain point',
  })
  type: TPlace;

  @Expose()
  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'Id of the stop or docking station, or null (parking, plain point)',
  })
  id: string | null;

  @Expose()
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Name of the stop or station, or null',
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
    description:
      'Trip, for public transport stretches saved with one; null otherwise',
  })
  tripId: string | null;

  @Expose()
  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Line, for public transport stretches only',
  })
  routeId: string | null;

  @Expose()
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'L3',
    description: 'Short name of the line (or the long one if it has none)',
  })
  lineName: string | null;
}
