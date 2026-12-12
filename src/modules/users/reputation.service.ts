import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { IncidentVote } from '../../database/entities/community/incident-vote.entity';
import { Incident } from '../../database/entities/community/incident.entity';
import { TIncidentVote } from '../../database/enums';
import { ReputationResponseDto } from './dto/reputation-response.dto';
import {
  POINTS_PER_NOT_USEFUL_VOTE,
  POINTS_PER_USEFUL_VOTE,
} from './users.constants';

/**
 * Reputation of a user. It is not stored: it follows from the votes on the
 * incidents they reported, so it can never disagree with them.
 */
@Injectable()
export class ReputationService {
  constructor(
    @InjectRepository(Incident)
    private readonly incidentsRepo: Repository<Incident>,
  ) {}

  async find(userId: string): Promise<ReputationResponseDto> {
    // Without GROUP BY there is always one row, with zeros without incidents.
    // COUNT is a bigint, which pg returns as a string.
    const counts = (await this.incidentsRepo
      .createQueryBuilder('i')
      .select(
        'CAST(COUNT(DISTINCT i.incidentId) AS integer)',
        'incidentsPublished',
      )
      .addSelect(
        'CAST(COUNT(*) FILTER (WHERE v.vote = :useful) AS integer)',
        'usefulVotesReceived',
      )
      .addSelect(
        'CAST(COUNT(*) FILTER (WHERE v.vote = :notUseful) AS integer)',
        'notUsefulVotesReceived',
      )
      .leftJoin(IncidentVote, 'v', 'v.incidentId = i.incidentId')
      .where('i.userId = :userId', { userId })
      .setParameters({
        useful: TIncidentVote.USEFUL,
        notUseful: TIncidentVote.NOT_USEFUL,
      })
      .getRawOne<Omit<ReputationResponseDto, 'points'>>())!;

    return {
      points: Math.max(
        0,
        counts.usefulVotesReceived * POINTS_PER_USEFUL_VOTE +
          counts.notUsefulVotesReceived * POINTS_PER_NOT_USEFUL_VOTE,
      ),
      ...counts,
    };
  }
}
