import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { IncidentVote } from '../../database/entities/community/incident-vote.entity';
import { Incident } from '../../database/entities/community/incident.entity';
import {
  TDataSource,
  TIncidentValidation,
  TIncidentVote,
} from '../../database/enums';
import { IncidentVotesResponseDto } from './dto/incident-votes-response.dto';

interface VotesRow extends IncidentVotesResponseDto {
  incidentId: string;
}

const noVotes = (): IncidentVotesResponseDto => ({
  useful: 0,
  notUseful: 0,
  myVote: null,
});

@Injectable()
export class IncidentVotesService {
  constructor(
    @InjectRepository(IncidentVote)
    private readonly votesRepo: Repository<IncidentVote>,
    @InjectRepository(Incident)
    private readonly incidentsRepo: Repository<Incident>,
  ) {}

  /**
   * The votes of each incident, in the order of `incidentIds`, with a single
   * query. `userId` is the caller, or null without token.
   */
  async findFor(
    incidentIds: string[],
    userId: string | null,
  ): Promise<IncidentVotesResponseDto[]> {
    if (incidentIds.length === 0) {
      return [];
    }
    const rows = await this.votesRepo
      .createQueryBuilder('v')
      .select('v.incidentId', 'incidentId')
      // COUNT is a bigint, which pg returns as a string
      .addSelect(
        'CAST(COUNT(*) FILTER (WHERE v.vote = :useful) AS integer)',
        'useful',
      )
      .addSelect(
        'CAST(COUNT(*) FILTER (WHERE v.vote = :notUseful) AS integer)',
        'notUseful',
      )
      // At most one row per user. `= NULL` matches none, so null without token
      .addSelect(
        'MAX(CAST(v.vote AS text)) FILTER (WHERE v.userId = :userId)',
        'myVote',
      )
      .where('v.incidentId IN (:...incidentIds)', { incidentIds })
      .setParameters({
        useful: TIncidentVote.USEFUL,
        notUseful: TIncidentVote.NOT_USEFUL,
        userId,
      })
      .groupBy('v.incidentId')
      .getRawMany<VotesRow>();

    const votes = new Map(
      rows.map(({ incidentId, ...counts }) => [incidentId, counts]),
    );
    return incidentIds.map((id) => votes.get(id) ?? noVotes());
  }

  /**
   * Votes an incident as the user, or changes the vote it had. 404 if it does
   * not exist or was dismissed, 403 if the user reported it or it is official.
   */
  async vote(
    userId: string,
    incidentId: string,
    vote: TIncidentVote,
  ): Promise<IncidentVotesResponseDto> {
    const incident = await this.findIncident(incidentId);
    if (incident.userId === userId) {
      throw new ForbiddenException('You cannot vote your own incident');
    }
    // Hidden from everyone but its author, as in IncidentsService.findOne
    if (incident.validation === TIncidentValidation.DISMISSED) {
      throw notFound(incidentId);
    }
    if (incident.source !== TDataSource.COMMUNITY) {
      throw new ForbiddenException('Official incidents cannot be voted');
    }
    // One INSERT ... ON CONFLICT: two requests at the same time leave one vote
    await this.votesRepo.upsert({ incidentId, userId, vote }, [
      'incidentId',
      'userId',
    ]);
    return this.findOne(incidentId, userId);
  }

  /** Removes the vote of the user. Without a vote, it changes nothing. */
  async remove(
    userId: string,
    incidentId: string,
  ): Promise<IncidentVotesResponseDto> {
    await this.findIncident(incidentId);
    await this.votesRepo.delete({ incidentId, userId });
    return this.findOne(incidentId, userId);
  }

  private async findOne(
    incidentId: string,
    userId: string,
  ): Promise<IncidentVotesResponseDto> {
    const [votes] = await this.findFor([incidentId], userId);
    return votes;
  }

  private async findIncident(incidentId: string): Promise<Incident> {
    const incident = await this.incidentsRepo.findOneBy({ incidentId });
    if (!incident) {
      throw notFound(incidentId);
    }
    return incident;
  }
}

function notFound(incidentId: string): NotFoundException {
  return new NotFoundException(`Incident ${incidentId} not found`);
}
