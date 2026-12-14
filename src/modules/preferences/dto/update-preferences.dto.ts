import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { AllowedTransitMode } from '../../routes/enums/allowed-transit-mode.enum';
import { RoutingPreference } from '../../routes/enums/routing-preference.enum';
import { Language } from '../enums/language.enum';

export const MAX_DEPARTURE_NOTICE = 120;
export const MAX_WALKING_SPEED = 5;
export const MAX_BIKING_SPEED = 15;

// Unlike IsOptional, null is not accepted: these columns cannot be empty
const unlessMissing = () => ValidateIf((_, value) => value !== undefined);

export class UpdatePreferencesDto {
  @ApiPropertyOptional({ enum: Language, enumName: 'Language' })
  @IsOptional()
  @IsEnum(Language)
  language?: Language;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  vibrateOnArrival?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  notifyIncidents?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  notifyDeparture?: boolean;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 0,
    maximum: MAX_DEPARTURE_NOTICE,
    description: 'Minutes before departure to notify',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_DEPARTURE_NOTICE)
  departureNotice?: number;

  @ApiPropertyOptional({
    description: 'Save the trips of the user and recommend the usual ones',
  })
  @IsOptional()
  @IsBoolean()
  recommendationsEnabled?: boolean;

  @ApiPropertyOptional({
    exclusiveMinimum: true,
    minimum: 0,
    maximum: MAX_WALKING_SPEED,
    description: 'm/s',
  })
  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @IsPositive()
  @Max(MAX_WALKING_SPEED)
  walkingSpeed?: number;

  @ApiPropertyOptional({
    exclusiveMinimum: true,
    minimum: 0,
    maximum: MAX_BIKING_SPEED,
    description: 'm/s',
  })
  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @IsPositive()
  @Max(MAX_BIKING_SPEED)
  bikingSpeed?: number;

  @ApiPropertyOptional({
    enum: RoutingPreference,
    enumName: 'RoutingPreference',
    description: 'What matters most in a route, as in GET /routes',
  })
  @unlessMissing()
  @IsEnum(RoutingPreference)
  routingPreference?: RoutingPreference;

  @ApiPropertyOptional({
    enum: AllowedTransitMode,
    enumName: 'AllowedTransitMode',
    isArray: true,
    minItems: 1,
    uniqueItems: true,
    example: [AllowedTransitMode.SUBWAY, AllowedTransitMode.BUS],
    description:
      'Kinds of public transport the routes may use, as in GET /routes. ' +
      'Replaces the saved list; send them all to allow any',
  })
  @unlessMissing()
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique({ message: 'transitModes must not repeat a value' })
  @IsEnum(AllowedTransitMode, { each: true })
  transitModes?: AllowedTransitMode[];

  @ApiPropertyOptional({
    description: 'Only wheelchair accessible routes, as in GET /routes',
  })
  @unlessMissing()
  @IsBoolean()
  wheelchair?: boolean;

  @ApiPropertyOptional({
    description: 'Include routes with their own bike (`BIKE` in `modes`)',
  })
  @unlessMissing()
  @IsBoolean()
  useOwnBike?: boolean;

  @ApiPropertyOptional({
    description: 'Include shared bikes (`BIKE_SHARE` in `modes`)',
  })
  @unlessMissing()
  @IsBoolean()
  useBikeShare?: boolean;
}
