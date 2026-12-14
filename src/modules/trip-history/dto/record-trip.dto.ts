import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsISO8601,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Length,
  Matches,
  ValidateNested,
} from 'class-validator';
import { SanitizeText } from '../../../common/validation/sanitize-text';
import {
  TFrequentPlace,
  TimePreference,
  TTripKind,
} from '../../../database/enums';
import { PLACE_NAME_MAX_LENGTH } from '../trip-history.constants';

const WITH_ZONE = /(Z|[+-]\d{2}:\d{2})$/;

export class TripPlaceDto {
  @ApiProperty({
    minLength: 1,
    maxLength: PLACE_NAME_MAX_LENGTH,
    example: 'Casa',
    description: 'As the user sees it',
  })
  @SanitizeText()
  @IsString()
  @Length(1, PLACE_NAME_MAX_LENGTH)
  name: string;

  @ApiProperty({ minimum: -90, maximum: 90, example: 41.387 })
  @IsNumber()
  @IsLatitude()
  lat: number;

  @ApiProperty({ minimum: -180, maximum: 180, example: 2.17 })
  @IsNumber()
  @IsLongitude()
  lon: number;
}

export class TripDestinationDto extends TripPlaceDto {
  @ApiPropertyOptional({
    enum: TFrequentPlace,
    enumName: 'FrequentPlaceType',
    default: TFrequentPlace.CUSTOM,
    description: 'Which of their frequent places it is, if it is one',
  })
  @IsOptional()
  @IsEnum(TFrequentPlace)
  type?: TFrequentPlace;
}

export class RecordTripDto {
  @ApiProperty({
    enum: TTripKind,
    enumName: 'TripKind',
    description:
      '`SEARCHED`: asked how to get there. `STARTED`: began to follow a route',
  })
  @IsEnum(TTripKind)
  kind: TTripKind;

  @ApiProperty({ type: TripPlaceDto })
  @IsObject()
  @ValidateNested()
  @Type(() => TripPlaceDto)
  origin: TripPlaceDto;

  @ApiProperty({ type: TripDestinationDto })
  @IsObject()
  @ValidateNested()
  @Type(() => TripDestinationDto)
  destination: TripDestinationDto;

  @ApiProperty({
    enum: TimePreference,
    enumName: 'TimePreference',
    description: 'Whether `time` is the arrival or the departure',
  })
  @IsEnum(TimePreference)
  timeMode: TimePreference;

  @ApiProperty({
    format: 'date-time',
    example: '2026-12-14T07:30:00Z',
    description:
      'When the user leaves or arrives: from 24 h ago to 60 days from now',
  })
  @IsISO8601({ strict: true })
  @Matches(WITH_ZONE, {
    message: '$property must have a time zone (Z or +01:00)',
  })
  time: string;
}
