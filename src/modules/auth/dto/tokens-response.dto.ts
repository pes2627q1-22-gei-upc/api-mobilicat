import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

export class TokensResponseDto {
  @Expose()
  @ApiProperty({
    description: 'JWT to send as `Authorization: Bearer <accessToken>`',
  })
  accessToken: string;

  @Expose()
  @ApiProperty({
    description:
      'Single use: POST /auth/refresh exchanges it for new tokens. ' +
      'Presenting it a second time signs the device out.',
  })
  refreshToken: string;

  @Expose()
  @ApiProperty({ enum: ['Bearer'] })
  tokenType: 'Bearer';

  @Expose()
  @ApiProperty({ description: 'Seconds until the access token expires' })
  expiresIn: number;
}
