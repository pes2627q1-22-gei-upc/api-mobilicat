import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsLatitude,
  IsLongitude,
  IsString,
  Length,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  SEARCH_MAX_LENGTH,
  SEARCH_MIN_LENGTH,
} from '../../../common/dto/search-query.dto';
import { IsInServiceArea } from '../../../common/validation/service-area';
import { SanitizeText } from '../../../common/validation/sanitize-text';
import type { GeocodingResultType } from '../enums/geocoding-result-type.enum';
import { GeocodingTypesProperty } from './geocoding-types.property';

// Initial limits, kept here so they are easy to change
export const AUTOCOMPLETE_DEFAULT_LIMIT = 5;
export const AUTOCOMPLETE_MAX_LIMIT = 10;
export const GEOCODING_SEARCH_DEFAULT_LIMIT = 10;
export const GEOCODING_SEARCH_MAX_LIMIT = 20;

// lat and lon go together: as soon as one is sent, both are validated
const hasFocus = (query: GeocodingTextQueryDto): boolean =>
  query.lat !== undefined || query.lon !== undefined;

/** Text and optional focus point, common to autocomplete and search. */
abstract class GeocodingTextQueryDto {
  @ApiProperty({
    minLength: SEARCH_MIN_LENGTH,
    maxLength: SEARCH_MAX_LENGTH,
    example: 'Carrer de Mallorca 401',
    description:
      'What the user typed: an address, a street, a place or a road ' +
      'kilometre. A municipality after a comma narrows it ' +
      '(`Major 10, Girona`)',
  })
  @SanitizeText()
  @IsString()
  @Length(SEARCH_MIN_LENGTH, SEARCH_MAX_LENGTH)
  q: string;

  @ApiPropertyOptional({
    minimum: -90,
    maximum: 90,
    example: 41.3851,
    description:
      'With lon, the point the results should be near: the user, or the ' +
      'centre of the map. **Send it whenever the app has one.** Of two ' +
      'equally good matches the nearer goes first, and each result carries ' +
      'its distance. Without it, results from all of Catalonia are ranked ' +
      'by the text alone: `q=sants` may put Carrer de Sants in Santa ' +
      'Coloma de Gramenet before the Sants neighbourhood of Barcelona. ' +
      "Without the user's location, a point near their home or a place " +
      'they often go to is better than none',
  })
  @ValidateIf(hasFocus)
  @Type(() => Number)
  @IsLatitude()
  @IsInServiceArea('lon')
  lat?: number;

  @ApiPropertyOptional({ minimum: -180, maximum: 180, example: 2.1734 })
  @ValidateIf(hasFocus)
  @Type(() => Number)
  @IsLongitude()
  lon?: number;

  @GeocodingTypesProperty()
  types?: GeocodingResultType[];

  abstract limit: number;
}

export class AutocompleteQueryDto extends GeocodingTextQueryDto {
  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: AUTOCOMPLETE_MAX_LIMIT,
    default: AUTOCOMPLETE_DEFAULT_LIMIT,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(AUTOCOMPLETE_MAX_LIMIT)
  limit: number = AUTOCOMPLETE_DEFAULT_LIMIT;
}

export class GeocodingSearchQueryDto extends GeocodingTextQueryDto {
  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: GEOCODING_SEARCH_MAX_LIMIT,
    default: GEOCODING_SEARCH_DEFAULT_LIMIT,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(GEOCODING_SEARCH_MAX_LIMIT)
  limit: number = GEOCODING_SEARCH_DEFAULT_LIMIT;
}
