import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { GeoPointDto } from '../../../common/dto/geo-point.dto';
import { describeEnum } from '../../../common/helpers/enum-description.helper';
import {
  GEOCODING_RESULT_TYPE_DESCRIPTIONS,
  GeocodingResultType,
} from '../enums/geocoding-result-type.enum';

export class GeocodingResultDto {
  @ApiProperty({
    example: 'icgc:3q2-7wHBmXz1aY0c',
    description:
      'Opaque id, to key the result in a list. Not stable over time: do ' +
      'not store it',
  })
  id: string;

  @ApiProperty({
    enum: GeocodingResultType,
    enumName: 'GeocodingResultType',
    description: describeEnum(
      'What the result is',
      GEOCODING_RESULT_TYPE_DESCRIPTIONS,
    ),
  })
  type: GeocodingResultType;

  @ApiProperty({ example: 'Carrer de Mallorca 401' })
  name: string;

  @ApiProperty({
    example: 'Carrer de Mallorca 401, Barcelona',
    description: 'Full text to display',
  })
  label: string;

  @ApiProperty({ type: String, nullable: true, example: 'Barcelona' })
  municipality: string | null;

  @ApiProperty({ type: String, nullable: true, example: '08013' })
  postalCode: string | null;

  @ApiProperty({ type: GeoPointDto })
  geom: GeoPointDto;

  @ApiPropertyOptional({
    type: 'integer',
    description:
      'Meters to lat/lon: always in reverse, only with lat and lon in ' +
      'autocomplete and search',
  })
  distance?: number;
}

export class GeocodingResponseDto {
  @ApiProperty({ type: GeocodingResultDto, isArray: true })
  results: GeocodingResultDto[];

  @ApiProperty({
    example: '© Institut Cartogràfic i Geològic de Catalunya (ICGC)',
    description: 'Source of the data, to show under the results',
  })
  attribution: string;
}
