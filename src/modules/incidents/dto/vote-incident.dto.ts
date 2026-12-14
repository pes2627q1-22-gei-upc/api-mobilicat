import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { TIncidentVote } from '../../../database/enums';

export class VoteIncidentDto {
  @ApiProperty({ enum: TIncidentVote, enumName: 'TIncidentVote' })
  @IsEnum(TIncidentVote)
  vote: TIncidentVote;
}
