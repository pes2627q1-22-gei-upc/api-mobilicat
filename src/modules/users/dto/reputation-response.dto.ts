import { ApiProperty } from '@nestjs/swagger';
import {
  MAX_REWARDED_ARRIVALS_PER_DAY,
  POINTS_PER_NOT_USEFUL_VOTE,
  POINTS_PER_USEFUL_VOTE,
  POINTS_PER_VALIDATED_ARRIVAL,
  REPORTS_TO_VALIDATE_ARRIVAL,
} from '../users.constants';

/** What the community thinks of the incidents and arrivals a user reported. */
export class ReputationResponseDto {
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    description:
      `${POINTS_PER_USEFUL_VOTE} per useful vote received, ` +
      `${POINTS_PER_NOT_USEFUL_VOTE} per not useful one and ` +
      `${POINTS_PER_VALIDATED_ARRIVAL} per validated arrival report (up to ` +
      `${MAX_REWARDED_ARRIVALS_PER_DAY} reports a day), never below 0`,
  })
  points: number;

  @ApiProperty({ type: 'integer' })
  incidentsPublished: number;

  @ApiProperty({ type: 'integer' })
  usefulVotesReceived: number;

  @ApiProperty({ type: 'integer' })
  notUsefulVotesReceived: number;

  @ApiProperty({
    type: 'integer',
    minimum: 0,
    description:
      'Arrival reports of the user about a vehicle that at least ' +
      `${REPORTS_TO_VALIDATE_ARRIVAL} people reported at the same stop. ` +
      'Also the ones over the daily limit of points',
  })
  arrivalReportsValidated: number;
}
