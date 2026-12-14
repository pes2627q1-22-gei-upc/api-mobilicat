import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { FAVOURITE_NAME_MAX_LENGTH } from '../../../common/validation/favourite-fields';
import { SanitizeText } from '../../../common/validation/sanitize-text';
import { TimePreference, TRecurrence } from '../../../database/enums';
import { TARGET_TIME } from '../../favourite-routes/dto/create-favourite-route.dto';
import { Weekday } from '../../favourite-routes/enums/weekday.enum';
import { ScheduledTripPlaceDto } from './scheduled-trip-place.dto';

export const MAX_ALERT_MINUTES = 120;
export const MAX_DURATION_MINUTES = 1440;

// Together with @IsISO8601, which rejects 2026-02-31 but allows a time
const DATE_ONLY = /^2\d{3}-\d{2}-\d{2}$/;

export class CreateScheduledTripDto {
  @ApiProperty({
    minLength: 1,
    maxLength: FAVOURITE_NAME_MAX_LENGTH,
    example: 'Feina',
  })
  @SanitizeText()
  @IsString()
  @Length(1, FAVOURITE_NAME_MAX_LENGTH)
  name: string;

  @ApiProperty({ type: ScheduledTripPlaceDto })
  @IsObject()
  @ValidateNested()
  @Type(() => ScheduledTripPlaceDto)
  origin: ScheduledTripPlaceDto;

  @ApiProperty({ type: ScheduledTripPlaceDto })
  @IsObject()
  @ValidateNested()
  @Type(() => ScheduledTripPlaceDto)
  destination: ScheduledTripPlaceDto;

  @ApiProperty({
    enum: TimePreference,
    enumName: 'TimePreference',
    description: 'Whether `time` is the arrival or the departure',
  })
  @IsEnum(TimePreference)
  timeMode: TimePreference;

  @ApiProperty({
    description: 'HH:MM, 24 hours, local time (Europe/Madrid)',
    example: '09:00',
  })
  @Matches(TARGET_TIME, { message: 'time must be HH:MM' })
  time: string;

  @ApiProperty({
    format: 'date',
    example: '2026-12-14',
    description: 'Day of the trip, or first day it applies if it is `WEEKLY`',
  })
  @IsISO8601({ strict: true })
  @Matches(DATE_ONLY, { message: 'startDate must be YYYY-MM-DD' })
  startDate: string;

  @ApiProperty({
    enum: TRecurrence,
    enumName: 'Recurrence',
    description:
      '`ONCE`: only on `startDate`. `WEEKLY`: every week on `weekdays`, ' +
      'from `startDate` on',
  })
  @IsEnum(TRecurrence)
  recurrence: TRecurrence;

  @ApiPropertyOptional({
    enum: Weekday,
    enumName: 'Weekday',
    isArray: true,
    example: [Weekday.MONDAY, Weekday.WEDNESDAY],
    description: 'At least one if it is `WEEKLY`. Ignored if it is `ONCE`',
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(Weekday, { each: true })
  weekdays?: Weekday[];

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Saved route of the user the trip comes from',
  })
  @IsOptional()
  @IsUUID()
  favouriteRouteId?: string | null;

  @ApiPropertyOptional({
    type: 'integer',
    nullable: true,
    minimum: 1,
    maximum: MAX_ALERT_MINUTES,
    description: 'Minutes before leaving to notify. Null for no alert',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_ALERT_MINUTES)
  alertMinutesBefore?: number | null;

  @ApiPropertyOptional({
    type: 'integer',
    nullable: true,
    minimum: 1,
    maximum: MAX_DURATION_MINUTES,
    description:
      'Expected length of the trip. Tells when to leave if `time` is the ' +
      'arrival',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_DURATION_MINUTES)
  durationMinutes?: number | null;

  @ApiPropertyOptional({
    default: false,
    description:
      'Copy it to the Google Calendar of the user. Without one connected, ' +
      'it waits until there is (`PUT /me/google-calendar`)',
  })
  // Not @IsOptional(): null is not valid
  @ValidateIf((dto: CreateScheduledTripDto) => dto.syncToGoogle !== undefined)
  @IsBoolean()
  syncToGoogle?: boolean;
}
