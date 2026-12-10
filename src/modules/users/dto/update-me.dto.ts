import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  registerDecorator,
  ValidateIf,
} from 'class-validator';
import { toServiceDate } from '../../../common/helpers/service-time.helper';
import { NICKNAME_PATTERN } from '../../auth/dto/register.dto';

export const PREFERRED_NAME_MAX_LENGTH = 50;
export const BIO_MAX_LENGTH = 160;
/** Earliest birth date a user can set. */
export const MIN_BIRTH_DATE = '1900-01-01';
/** "Today" for a birth date is today in Catalonia. */
const BIRTH_DATE_TIME_ZONE = 'Europe/Madrid';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// Unlike @IsOptional, only a missing field skips validation: null is a 400,
// because the columns are NOT NULL
const unlessMissing = () => ValidateIf((_, value) => value !== undefined);

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// A blank bio is no bio
const trimToNull = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

/** True for a real calendar date written as YYYY-MM-DD. */
export function isCalendarDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  // Date rolls 2026-02-30 over to 2026-03-02
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** A YYYY-MM-DD date from MIN_BIRTH_DATE to today. */
function IsBirthDate(): PropertyDecorator {
  return (target: object, propertyName: string | symbol) => {
    registerDecorator({
      name: 'isBirthDate',
      target: target.constructor,
      propertyName: propertyName as string,
      options: {
        message: ({ property }) =>
          `${property} must be a YYYY-MM-DD date from ${MIN_BIRTH_DATE} ` +
          'to today',
      },
      validator: {
        validate(value: unknown): boolean {
          if (typeof value !== 'string' || !isCalendarDate(value)) {
            return false;
          }
          const today = toServiceDate(new Date(), BIRTH_DATE_TIME_ZONE);
          // YYYY-MM-DD strings sort as dates
          return value >= MIN_BIRTH_DATE && value <= today;
        },
      },
    });
  };
}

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
    nullable: true,
    type: String,
    description: 'A few words about the user. Null or blank removes it.',
    maxLength: BIO_MAX_LENGTH,
    example: 'Faig servir el bus cada dia per anar a la uni.',
  })
  @Transform(trimToNull)
  @IsOptional()
  @IsString()
  @MaxLength(BIO_MAX_LENGTH)
  bio?: string | null;

  @ApiProperty({
    required: false,
    nullable: true,
    type: String,
    format: 'date',
    description: `From ${MIN_BIRTH_DATE} to today. Null removes it.`,
    example: '2003-03-12',
  })
  @IsOptional()
  @IsBirthDate()
  birthDate?: string | null;
}
