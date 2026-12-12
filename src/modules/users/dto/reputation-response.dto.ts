import { ApiProperty } from '@nestjs/swagger';
import {
  POINTS_PER_NOT_USEFUL_VOTE,
  POINTS_PER_USEFUL_VOTE,
} from '../users.constants';

/** What the community thinks of the incidents a user reported. */
export class ReputationResponseDto {
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    description:
      `${POINTS_PER_USEFUL_VOTE} per useful vote received and ` +
      `${POINTS_PER_NOT_USEFUL_VOTE} per not useful one, never below 0`,
  })
  points: number;

  @ApiProperty({ type: 'integer' })
  incidentsPublished: number;

  @ApiProperty({ type: 'integer' })
  usefulVotesReceived: number;

  @ApiProperty({ type: 'integer' })
  notUsefulVotesReceived: number;
}
