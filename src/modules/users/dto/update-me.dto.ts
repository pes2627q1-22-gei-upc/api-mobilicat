import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNumber,
  IsPositive,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { NICKNAME_PATTERN } from '../../auth/dto/register.dto';

/** Fastest walking speed a user can set, m/s. */
export const MAX_WALKING_SPEED = 5;
/** Fastest biking speed a user can set, m/s. */
export const MAX_BIKING_SPEED = 15;
export const PREFERRED_NAME_MAX_LENGTH = 50;

// Unlike @IsOptional, only a missing field skips validation: null is a 400,
// because the columns are NOT NULL
const unlessMissing = () => ValidateIf((_, value) => value !== undefined);

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const speed = { allowNaN: false, allowInfinity: false };

/** The fields of the account a user can change. Missing ones stay as they are. */
export class UpdateMeDto {
  @ApiProperty({
    required: false,
    description: 'Login name: 3 to 30 letters, digits, dots or underscores',
    example: 'marta.vila',
  })
  @unlessMissing()
  @IsString()
  @Matches(NICKNAME_PATTERN, {
    message: 'nickname must be 3 to 30 letters, digits, dots or underscores',
  })
  nickname?: string;

  @ApiProperty({
    required: false,
    format: 'email',
    description: 'Stored in lowercase',
  })
  // users.email is stored in lowercase
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @unlessMissing()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @ApiProperty({
    required: false,
    description: 'Name shown in the app',
    minLength: 1,
    maxLength: PREFERRED_NAME_MAX_LENGTH,
    example: 'Marta',
  })
  @Transform(trim)
  @unlessMissing()
  @IsString()
  @Length(1, PREFERRED_NAME_MAX_LENGTH)
  preferredName?: string;

  @ApiProperty({
    required: false,
    description: 'm/s',
    exclusiveMinimum: true,
    minimum: 0,
    maximum: MAX_WALKING_SPEED,
    example: 1.4,
  })
  @unlessMissing()
  @IsNumber(speed)
  @IsPositive()
  @Max(MAX_WALKING_SPEED)
  walkingSpeed?: number;

  @ApiProperty({
    required: false,
    description: 'm/s',
    exclusiveMinimum: true,
    minimum: 0,
    maximum: MAX_BIKING_SPEED,
    example: 4.5,
  })
  @unlessMissing()
  @IsNumber(speed)
  @IsPositive()
  @Max(MAX_BIKING_SPEED)
  bikingSpeed?: number;
}
