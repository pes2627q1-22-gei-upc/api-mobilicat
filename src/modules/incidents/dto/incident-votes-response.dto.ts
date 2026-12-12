import { ApiProperty } from '@nestjs/swagger';
import { TIncidentVote } from '../../../database/enums';

/** The votes of an incident, and the one of the caller. */
export class IncidentVotesResponseDto {
  @ApiProperty({ type: 'integer', description: 'Users who found it useful' })
  useful: number;

  @ApiProperty({
    type: 'integer',
    description: 'Users who did not find it useful',
  })
  notUseful: number;

  @ApiProperty({
    enum: TIncidentVote,
    enumName: 'TIncidentVote',
    nullable: true,
    description: 'The vote of the caller. Null without vote or without token',
  })
  myVote: TIncidentVote | null;
}
