import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { PasswordDto } from './password.dto';

export class ResetPasswordDto extends PasswordDto {
  @ApiProperty({ description: 'The `token` of the link sent by email' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  token: string;
}
