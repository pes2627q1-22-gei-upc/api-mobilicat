import { ApiProperty } from '@nestjs/swagger';
import { IsJWT } from 'class-validator';

export class GoogleLoginDto {
  @ApiProperty({
    description:
      'ID token (a JWT) that the app gets from Google Sign-In, with our Web ' +
      'client ID as serverClientId',
  })
  @IsJWT()
  idToken: string;
}
