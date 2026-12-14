import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsString,
  Length,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  FAVOURITE_NAME_MAX_LENGTH,
  MAX_COLOR,
} from '../../../common/validation/favourite-fields';
import { SanitizeText } from '../../../common/validation/sanitize-text';
import { IsInServiceArea } from '../../../common/validation/service-area';

// Written out instead of PartialType(Create): lat and lon must come together,
// and PartialType's own ValidateIf would skip a missing one.

// Only a missing field skips validation: null is a 400 (NOT NULL columns)
const isSent = (_: object, value: unknown): boolean => value !== undefined;

// As soon as one of lat / lon is sent, both are validated
const movesPoint = (dto: UpdateFavouriteLocationDto): boolean =>
  dto.lat !== undefined || dto.lon !== undefined;

export class UpdateFavouriteLocationDto {
  @ApiPropertyOptional({
    description: 'Name (tag) the user gives it',
    minLength: 1,
    maxLength: FAVOURITE_NAME_MAX_LENGTH,
  })
  @ValidateIf(isSent)
  @SanitizeText()
  @IsString()
  @Length(1, FAVOURITE_NAME_MAX_LENGTH)
  name?: string;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 0,
    maximum: MAX_COLOR,
    description: 'Color as 0xRRGGBBAA',
  })
  @ValidateIf(isSent)
  @IsInt()
  @Min(0)
  @Max(MAX_COLOR)
  color?: number;

  @ApiPropertyOptional({
    minimum: -90,
    maximum: 90,
    description: 'Send it together with lon to move the location',
  })
  @ValidateIf(movesPoint)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @IsLatitude()
  @IsInServiceArea('lon')
  lat?: number;

  @ApiPropertyOptional({
    minimum: -180,
    maximum: 180,
    description: 'Send it together with lat to move the location',
  })
  @ValidateIf(movesPoint)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @IsLongitude()
  lon?: number;
}
