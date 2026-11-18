import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';

// No @, so that a login identifier tells a nickname from an email
export const NICKNAME_PATTERN = /^[A-Za-z0-9_.]{3,30}$/;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class RegisterDto {
  @ApiProperty({
    description: 'Login name: 3 to 30 letters, digits, dots or underscores',
    example: 'marta.vila',
  })
  @IsString()
  @Matches(NICKNAME_PATTERN, {
    message: 'nickname must be 3 to 30 letters, digits, dots or underscores',
  })
  nickname: string;

  @ApiProperty({ format: 'email', description: 'Stored in lowercase' })
  // users.email is stored in lowercase
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiProperty({
    minLength: PASSWORD_MIN_LENGTH,
    maxLength: PASSWORD_MAX_LENGTH,
  })
  @IsString()
  @Length(PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH)
  password: string;

  @ApiPropertyOptional({
    description: 'Name shown in the app. Defaults to the nickname',
    maxLength: 50,
    example: 'Marta',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 50)
  preferredName?: string;
}
