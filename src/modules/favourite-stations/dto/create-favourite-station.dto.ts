import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsString, IsUUID, Length, Max, Min } from 'class-validator';
import {
  FAVOURITE_NAME_MAX_LENGTH,
  MAX_COLOR,
} from '../../../common/validation/favourite-fields';
import { SanitizeText } from '../../../common/validation/sanitize-text';

export class CreateFavouriteStationDto {
  @ApiProperty({
    format: 'uuid',
    description: 'location_id of a stop or of a bike sharing station',
  })
  @IsUUID()
  stationId: string;

  @ApiProperty({
    description: 'Name the user gives it, e.g. "Home"',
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
}
