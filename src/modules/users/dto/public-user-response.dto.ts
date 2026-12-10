import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

/** What any signed-in user can see of another one: never the email. */
export class PublicUserResponseDto {
  @Expose()
  @ApiProperty({ format: 'uuid' })
  userId: string;

  @Expose()
  @ApiProperty({ description: 'Login name' })
  nickname: string;

  @Expose()
  @ApiProperty({ description: 'Name shown in the app' })
  preferredName: string;
}
