import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  Max,
  Min,
} from 'class-validator';
import { Language } from '../enums/language.enum';

export const MAX_DEPARTURE_NOTICE = 120;
export const MAX_WALKING_SPEED = 5;
export const MAX_BIKING_SPEED = 15;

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
}
