import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { TokensResponseDto } from './tokens-response.dto';
import { UserResponseDto } from './user-response.dto';

/** What a sign-in returns, whatever the method: the tokens and the user. */
export class AuthResponseDto extends TokensResponseDto {
  @Expose()
  @Type(() => UserResponseDto)
  @ApiProperty({ type: UserResponseDto })
  user: UserResponseDto;

  @Expose()
  @ApiProperty({
    description:
      'False for an account created with Google that has no password yet: ' +
      'the app then asks for one (POST /auth/password)',
  })
  hasPassword: boolean;
}
