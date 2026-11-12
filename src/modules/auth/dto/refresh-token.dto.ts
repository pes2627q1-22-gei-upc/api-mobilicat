import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class RefreshTokenDto {
  @ApiProperty({ description: 'Refresh token from the last login or refresh' })
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}
