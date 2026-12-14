import { ApiProperty } from '@nestjs/swagger';
import {
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';
import {
  FAVOURITE_NAME_MAX_LENGTH,
  MAX_COLOR,
} from '../../../common/validation/favourite-fields';
import { SanitizeText } from '../../../common/validation/sanitize-text';
import { IsInServiceArea } from '../../../common/validation/service-area';

export class CreateFavouriteLocationDto {
  @ApiProperty({
    description: 'Name (tag) the user gives it, e.g. "Home"',
    minLength: 1,
    maxLength: FAVOURITE_NAME_MAX_LENGTH,
    example: 'Casa',
  })
  @SanitizeText()
  @IsString()
  @Length(1, FAVOURITE_NAME_MAX_LENGTH)
  name: string;

  @ApiProperty({
    type: 'integer',
    minimum: 0,
    maximum: MAX_COLOR,
    description: 'Color as 0xRRGGBBAA',
    example: 0x7a88bfff,
  })
  @IsInt()
  @Min(0)
  @Max(MAX_COLOR)
  color: number;

  // IsNumber first: IsLatitude / IsLongitude also accept numeric strings
  @ApiProperty({ minimum: -90, maximum: 90, example: 41.3851 })
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @IsLatitude()
  @IsInServiceArea('lon')
  lat: number;

  @ApiProperty({ minimum: -180, maximum: 180, example: 2.1734 })
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @IsLongitude()
  lon: number;
}
