import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsEnum, IsOptional, MaxLength } from 'class-validator';
import { Language } from '../../preferences/enums/language.enum';

export class ForgotPasswordDto {
  @ApiProperty({ format: 'email' })
  // users.email is stored in lowercase
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiPropertyOptional({
    enum: Language,
    enumName: 'Language',
    default: Language.CA,
    description: 'Language of the email',
  })
  @IsOptional()
  @IsEnum(Language)
  language?: Language;
}
