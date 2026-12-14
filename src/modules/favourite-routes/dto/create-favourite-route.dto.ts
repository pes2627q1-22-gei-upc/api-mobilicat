import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsObject,
  IsString,
  Length,
  Matches,
  ValidateNested,
} from 'class-validator';
import { FAVOURITE_NAME_MAX_LENGTH } from '../../../common/validation/favourite-fields';
import { SanitizeText } from '../../../common/validation/sanitize-text';
import { TimePreference } from '../../../database/enums';
import { Weekday } from '../enums/weekday.enum';
import { OtpItineraryDto } from './otp-itinerary.dto';

export const TARGET_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export class CreateFavouriteRouteDto {
  @ApiProperty({
    description: 'Name the user gives it',
    minLength: 1,
    maxLength: FAVOURITE_NAME_MAX_LENGTH,
    example: 'Casa → Feina',
  })
  @SanitizeText()
  @IsString()
  @Length(1, FAVOURITE_NAME_MAX_LENGTH)
  name: string;

  @ApiProperty({
    type: OtpItineraryDto,
    description: 'Itinerary as OpenTripPlanner returned it',
  })
  @IsObject()
  @ValidateNested()
  @Type(() => OtpItineraryDto)
  itinerary: OtpItineraryDto;

  @ApiProperty({
    enum: Weekday,
    enumName: 'Weekday',
    isArray: true,
    minItems: 1,
    description: 'Days the user makes this trip',
    example: [Weekday.MONDAY, Weekday.FRIDAY],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsEnum(Weekday, { each: true })
  weekdays: Weekday[];

  @ApiProperty({ description: 'HH:MM, 24 hours', example: '08:30' })
  @Matches(TARGET_TIME, { message: 'targetTime must be HH:MM' })
  targetTime: string;

  @ApiProperty({
    enum: TimePreference,
    enumName: 'TimePreference',
    description: 'Whether targetTime is the arrival or the departure time',
  })
  @IsEnum(TimePreference)
  timePreference: TimePreference;
}
