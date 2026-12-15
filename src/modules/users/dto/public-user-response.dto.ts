import { ApiProperty } from '@nestjs/swagger';
import { Expose, Transform } from 'class-transformer';
import { ReputationResponseDto } from './reputation-response.dto';

// Without a bio or a birth date: null, not a missing field
const orNull = () =>
  Transform(({ value }: { value: unknown }) => value ?? null);

/**
 * What any signed-in user can see of another one: never the email, the role
 * or the settings. The picture is at GET /users/{userId}/avatar.
 */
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

  @Expose()
  @orNull()
  @ApiProperty({ type: String, nullable: true })
  bio: string | null;

  @Expose()
  @orNull()
  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    example: '2003-03-12',
  })
  birthDate: string | null;

  @ApiProperty({ type: ReputationResponseDto })
  reputation: ReputationResponseDto;
}
