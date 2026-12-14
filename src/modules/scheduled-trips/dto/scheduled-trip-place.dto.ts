import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNumber,
  IsString,
  Length,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { SanitizeText } from '../../../common/validation/sanitize-text';

export const PLACE_NAME_MAX_LENGTH = 200;

/** One coordinate is never enough: with either of them, both are needed. */
const hasPoint = ({ lat, lon }: ScheduledTripPlaceDto) =>
  lat != null || lon != null;

export class ScheduledTripPlaceDto {
  @ApiProperty({
    minLength: 1,
    maxLength: PLACE_NAME_MAX_LENGTH,
    example: 'Plaça Catalunya',
  })
  @SanitizeText()
  @IsString()
  @Length(1, PLACE_NAME_MAX_LENGTH)
  name: string;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: -90,
    maximum: 90,
    example: 41.387,
    description: 'Latitude (WGS 84). Goes with `lon`: both or none',
  })
  @ValidateIf(hasPoint)
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat?: number | null;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: -180,
    maximum: 180,
    example: 2.17,
    description: 'Longitude (WGS 84). Goes with `lat`: both or none',
  })
  @ValidateIf(hasPoint)
  @IsNumber()
  @Min(-180)
  @Max(180)
  lon?: number | null;
}
