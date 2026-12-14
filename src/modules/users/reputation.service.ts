import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ArrivalReport } from '../../database/entities/community/arrival-report.entity';
import { IncidentVote } from '../../database/entities/community/incident-vote.entity';
import { Incident } from '../../database/entities/community/incident.entity';
import { TIncidentValidation, TIncidentVote } from '../../database/enums';
import { ReputationResponseDto } from './dto/reputation-response.dto';
import {
  MAX_REWARDED_ARRIVALS_PER_DAY,
  POINTS_PER_NOT_USEFUL_VOTE,
  POINTS_PER_USEFUL_VOTE,
  POINTS_PER_VALIDATED_ARRIVAL,
  REPORTS_TO_VALIDATE_ARRIVAL,
} from './users.constants';

type IncidentCounts = Omit<
  ReputationResponseDto,
  'points' | 'arrivalReportsValidated'
>;

interface ArrivalCounts {
  validated: number;
  /** The validated ones that give points: see MAX_REWARDED_ARRIVALS_PER_DAY. */
  rewarded: number;
}

/**
 * Arrival reports of a user ($1) whose call (a trip at a stop) has enough
 * reports ($2), and how many give points with the daily limit ($3). A user
 * reports each call once, so every report is from a different person. A call
 * with an ambiguous report does not count: each one may have seen a different
 * vehicle. The reports of a call come within minutes of each other, so the
 * hour only lets the query use the index on stop and time.
 */
const VALIDATED_ARRIVALS_QUERY = `
  SELECT COALESCE(sum("count"), 0)::int AS "validated",
         COALESCE(sum(LEAST("count", $3::int)), 0)::int AS "rewarded"
  FROM (
    SELECT count(*) AS "count"
    FROM "arrival_reports" mine
    WHERE mine."user_id" = $1
      AND (
        SELECT count(*) >= $2::int AND NOT bool_or(ar."is_ambiguous")
        FROM "arrival_reports" ar
        WHERE ar."stop_id" = mine."stop_id"
          AND ar."observed_at" BETWEEN mine."observed_at" - interval '1 hour'
                                   AND mine."observed_at" + interval '1 hour'
          AND ar."route_id" = mine."route_id"
          AND ar."trip_source_id" = mine."trip_source_id"
          AND ar."service_date" = mine."service_date"
          AND ar."stop_sequence" = mine."stop_sequence"
      )
    GROUP BY mine."service_date"
  ) days
`;

/**
 * Reputation of a user. It is not stored: it follows from the votes on the
 * incidents they reported and from the arrivals that others reported too, so
 * it can never disagree with them. The votes of the incidents an
 * administrator dismissed do not count.
 */
@Injectable()
export class ReputationService {
  constructor(
    @InjectRepository(Incident)
    private readonly incidentsRepo: Repository<Incident>,
    @InjectRepository(ArrivalReport)
    private readonly arrivalReportsRepo: Repository<ArrivalReport>,
  ) {}

  async find(userId: string): Promise<ReputationResponseDto> {
    const [counts, arrivals] = await Promise.all([
      this.countIncidents(userId),
      this.countArrivals(userId),
    ]);
    return {
      points: Math.max(
        0,
        counts.usefulVotesReceived * POINTS_PER_USEFUL_VOTE +
          counts.notUsefulVotesReceived * POINTS_PER_NOT_USEFUL_VOTE +
          arrivals.rewarded * POINTS_PER_VALIDATED_ARRIVAL,
      ),
      ...counts,
      arrivalReportsValidated: arrivals.validated,
    };
  }

  private async countArrivals(userId: string): Promise<ArrivalCounts> {
    // Always one row, with zeros without reports
    const [counts] = await this.arrivalReportsRepo.query<ArrivalCounts[]>(
      VALIDATED_ARRIVALS_QUERY,
      [userId, REPORTS_TO_VALIDATE_ARRIVAL, MAX_REWARDED_ARRIVALS_PER_DAY],
    );
    return counts;
  }

  private async countIncidents(userId: string): Promise<IncidentCounts> {
    // Without GROUP BY there is always one row, with zeros without incidents.
    // COUNT is a bigint, which pg returns as a string.
    return (
      (await this.incidentsRepo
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
        // In the join, not in the WHERE: a dismissed incident loses its votes,
        // but it still counts as published
        .leftJoin(
          IncidentVote,
          'v',
          'v.incidentId = i.incidentId AND i.validation != :dismissed',
        )
        .where('i.userId = :userId', { userId })
        .setParameters({
          useful: TIncidentVote.USEFUL,
          notUseful: TIncidentVote.NOT_USEFUL,
          dismissed: TIncidentValidation.DISMISSED,
        })
        .getRawOne<IncidentCounts>())!
    );
  }
}
