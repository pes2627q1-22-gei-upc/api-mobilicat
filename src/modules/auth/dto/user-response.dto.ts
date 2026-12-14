import { ApiProperty } from '@nestjs/swagger';
import { Expose, Transform } from 'class-transformer';
import { TRole } from '../../../database/enums';

// A user just created has no bio yet: null, not a missing field
const orNull = () =>
  Transform(({ value }: { value: unknown }) => value ?? null);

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
  @orNull()
  @ApiProperty({ type: String, nullable: true })
  bio: string | null;

  @Expose()
  @orNull()
  @ApiProperty({ type: String, format: 'date', nullable: true })
  birthDate: string | null;

  @Expose()
  @ApiProperty()
  isPremium: boolean;

  @Expose()
  @ApiProperty({
    enum: TRole,
    enumName: 'TRole',
    description: 'ADMIN: can use the /admin routes',
  })
  role: TRole;

  @Expose()
  @ApiProperty({ description: 'm/s. Changed with PATCH /me/preferences' })
  walkingSpeed: number;

  @Expose()
  @ApiProperty({ description: 'm/s. Changed with PATCH /me/preferences' })
  bikingSpeed: number;
}
