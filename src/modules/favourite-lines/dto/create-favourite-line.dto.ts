import { ApiProperty } from '@nestjs/swagger';
import {
  IsInt,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { CanonicalUuid } from '../../../common/validation/canonical-uuid';
import {
  FAVOURITE_NAME_MAX_LENGTH,
  MAX_COLOR,
} from '../../../common/validation/favourite-fields';
import { SanitizeText } from '../../../common/validation/sanitize-text';

// Unlike @IsOptional, only a missing field skips validation: null is a 400,
// because the columns are NOT NULL
const unlessMissing = () => ValidateIf((_, value) => value !== undefined);

export class CreateFavouriteLineDto {
  @ApiProperty({
    format: 'uuid',
    description: 'routeId of a line, as /lines returns it',
  })
  @CanonicalUuid()
  @IsUUID()
  routeId: string;

  @ApiProperty({
    required: false,
    description:
      'Name the user gives it. Missing: the short name of the line, or its ' +
      'long name if it has no short name',
    minLength: 1,
    maxLength: FAVOURITE_NAME_MAX_LENGTH,
    example: 'Al cole',
  })
  @unlessMissing()
  @SanitizeText()
  @IsString()
  @Length(1, FAVOURITE_NAME_MAX_LENGTH)
  name?: string;

  @ApiProperty({
    required: false,
    type: 'integer',
    minimum: 0,
    maximum: MAX_COLOR,
    description: 'Color as 0xRRGGBBAA. Missing: the color of the line',
    example: 0x7a88bfff,
  })
  @unlessMissing()
  @IsInt()
  @Min(0)
  @Max(MAX_COLOR)
  color?: number;
}
