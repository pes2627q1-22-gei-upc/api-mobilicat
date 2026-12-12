import { ApiProperty } from '@nestjs/swagger';
import { TAppealStatus } from '../../../database/enums';

export class RestrictionResponseDto {
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Written by the administrator',
  })
  reason: string | null;

  @ApiProperty({ format: 'date-time' })
  blockedAt: Date;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'Null: until an administrator lifts it',
  })
  blockedUntil: Date | null;
}

export class BlockAppealResponseDto {
  @ApiProperty({ format: 'uuid' })
  appealId: string;

  @ApiProperty({ enum: TAppealStatus, enumName: 'TAppealStatus' })
  status: TAppealStatus;

  @ApiProperty()
  message: string;

  @ApiProperty({ format: 'date-time' })
  createdAt: Date;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Answer of the administrator',
  })
  resolution: string | null;
}

export class ModerationStatusResponseDto {
  @ApiProperty({
    type: RestrictionResponseDto,
    nullable: true,
    description: 'Null if the account is not blocked',
  })
  restriction: RestrictionResponseDto | null;

  @ApiProperty({
    type: BlockAppealResponseDto,
    nullable: true,
    description: 'The last request to lift the current block',
  })
  blockAppeal: BlockAppealResponseDto | null;
}
