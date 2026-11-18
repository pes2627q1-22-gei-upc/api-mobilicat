import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

/** The account of a user, without its password. */
export class UserResponseDto {
  @Expose()
  @ApiProperty({ format: 'uuid' })
  userId: string;

  @Expose()
  @ApiProperty({ description: 'Login name' })
  nickname: string;

  @Expose()
  @ApiProperty({ format: 'email' })
  email: string;

  @Expose()
  @ApiProperty()
  preferredName: string;

  @Expose()
  @ApiProperty()
  isPremium: boolean;

  @Expose()
  @ApiProperty({ description: 'm/s' })
  walkingSpeed: number;

  @Expose()
  @ApiProperty({ description: 'm/s' })
  bikingSpeed: number;
}
