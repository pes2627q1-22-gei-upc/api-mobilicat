import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { type FindOptionsWhere, Not, Repository } from 'typeorm';
import { Incident } from '../../database/entities/community/incident.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { TDataSource, TIncidentValidation } from '../../database/enums';
import { CreateIncidentDto } from './dto/create-incident.dto';
import { IncidentResponseDto } from './dto/incident-response.dto';
import { IncidentVotesResponseDto } from './dto/incident-votes-response.dto';
import { ListIncidentsQueryDto } from './dto/list-incidents-query.dto';
import { UpdateIncidentDto } from './dto/update-incident.dto';
import { IncidentStatus } from './enums/incident-status.enum';
import {
  assertValidEnd,
  incidentStatus,
  resolveValidity,
  statusWhere,
} from './helpers/incident-validity.helper';
import { IncidentVotesService } from './incident-votes.service';
import { MAX_INCIDENTS_PER_LIST } from './incidents.constants';

/** What changes in an incident when its author edits it. */
type IncidentChanges = Partial<
  Pick<Incident, 'type' | 'description' | 'endsAt' | 'validation'>
>;

/**
 * An incident as the API returns it. `location` must be loaded (it is null
 * without stop). `userId` is the caller, or null without token.
 */
function toResponse(
  incident: Incident,
  votes: IncidentVotesResponseDto,
  userId: string | null,
  now: Date,
): IncidentResponseDto {
  return {
    incidentId: incident.incidentId,
    type: incident.type,
    source: incident.source,
    status: incidentStatus(incident, now),
    validation: incident.validation,
    agencyId: incident.agencyId,
    routeId: incident.routeId,
    // In the API a stop is identified by the location_id it shares
    stopId: incident.locationId,
    location: incident.location
      ? {
          type: 'Point',
          coordinates: [
            incident.location.geom.coordinates[0],
            incident.location.geom.coordinates[1],
          ],
        }
      : null,
    description: incident.description,
    startsAt: incident.startsAt,
    endsAt: incident.endsAt,
    createdAt: incident.createdAt,
    isMine: userId !== null && incident.userId === userId,
    votes,
  };
}

@Injectable()
export class IncidentsService {
  constructor(
    @InjectRepository(Incident)
    private readonly incidentsRepo: Repository<Incident>,
    @InjectRepository(Route) private readonly routesRepo: Repository<Route>,
    @InjectRepository(Stop) private readonly stopsRepo: Repository<Stop>,
    private readonly votesService: IncidentVotesService,
  ) {}

  /**
   * Incidents in a state (ACTIVE by default), the latest first. Without the
   * ones an administrator dismissed.
   */
  async findAll(
    query: ListIncidentsQueryDto,
    userId: string | null,
  ): Promise<IncidentResponseDto[]> {
    const now = new Date();
    const filters: FindOptionsWhere<Incident> = {
      validation: Not(TIncidentValidation.DISMISSED),
    };
    if (query.routeId) filters.routeId = query.routeId;
    if (query.stopId) filters.locationId = query.stopId;
    if (query.type) filters.type = query.type;

    const incidents = await this.incidentsRepo.find({
      // Each OR branch of the state takes the filters too
      where: statusWhere(query.status ?? IncidentStatus.ACTIVE, now).map(
        (condition) => ({ ...condition, ...filters }),
      ),
      relations: { location: true },
      order: { startsAt: 'DESC' },
      take: MAX_INCIDENTS_PER_LIST,
    });
    return this.toResponses(incidents, userId, now);
  }

  /** Incidents the user reported, in any state, the latest first. */
  async findMine(userId: string): Promise<IncidentResponseDto[]> {
    const now = new Date();
    const incidents = await this.incidentsRepo.find({
      where: { userId },
      relations: { location: true },
      order: { startsAt: 'DESC' },
      take: MAX_INCIDENTS_PER_LIST,
    });
    return this.toResponses(incidents, userId, now);
  }

  /** An incident. A dismissed one is only found by its author. */
  async findOne(
    incidentId: string,
    userId: string | null,
  ): Promise<IncidentResponseDto> {
    const incident = await this.incidentsRepo.findOne({
      where: { incidentId },
      relations: { location: true },
    });
    if (
      !incident ||
      (incident.validation === TIncidentValidation.DISMISSED &&
        incident.userId !== userId)
    ) {
      throw notFound(incidentId);
    }
    const [response] = await this.toResponses([incident], userId, new Date());
    return response;
  }

  /**
   * Reports an incident as the user. The line and the stop must exist and,
   * when both are sent, belong to the same operator, which the incident takes.
   */
  async create(
    userId: string,
    dto: CreateIncidentDto,
  ): Promise<IncidentResponseDto> {
    const { startsAt, endsAt } = resolveValidity(dto, new Date());
    const agencyId = await this.resolveAgency(dto.routeId, dto.stopId);

    const { incidentId } = await this.incidentsRepo.save(
      this.incidentsRepo.create({
        type: dto.type,
        source: TDataSource.COMMUNITY,
        agencyId,
        routeId: dto.routeId ?? null,
        locationId: dto.stopId ?? null,
        userId,
        description: dto.description,
        startsAt,
        endsAt,
      }),
    );
    // Read back with the location of the stop and the createdAt of Postgres
    return this.findOne(incidentId, userId);
  }

  /** Edits an incident of the user that has not ended. */
  async update(
    userId: string,
    incidentId: string,
    dto: UpdateIncidentDto,
  ): Promise<IncidentResponseDto> {
    const incident = await this.findEditable(userId, incidentId);

    const changes: IncidentChanges = {};
    if (dto.type !== undefined) changes.type = dto.type;
    if (dto.description !== undefined) changes.description = dto.description;
    if (
      incident.validation === TIncidentValidation.CONFIRMED &&
      ((dto.type ?? incident.type) !== incident.type ||
        (dto.description ?? incident.description) !== incident.description)
    ) {
      // What the administrator confirmed is not what it says now
      changes.validation = TIncidentValidation.UNCONFIRMED;
    }
    if (dto.endsAt !== undefined) {
      changes.endsAt = new Date(dto.endsAt);
      // The start does not change, so the same limits as when it was created
      assertValidEnd(incident.startsAt, changes.endsAt);
    }
    // Only the fields sent, and only on the incident of this user: an empty
    // body is a read
    if (Object.keys(changes).length > 0) {
      await this.incidentsRepo.update({ incidentId, userId }, changes);
    }
    return this.findOne(incidentId, userId);
  }

  /**
   * Closes an incident of the user: one happening now ends now (it stays in
   * the history), one that has not started is deleted (it never happened).
   */
  async close(userId: string, incidentId: string): Promise<void> {
    const incident = await this.findEditable(userId, incidentId);
    const now = new Date();

    if (incidentStatus(incident, now) === IncidentStatus.SCHEDULED) {
      await this.incidentsRepo.delete({ incidentId, userId });
    } else {
      await this.incidentsRepo.update({ incidentId, userId }, { endsAt: now });
    }
  }

  /** The incidents as the API returns them, with their votes. */
  private async toResponses(
    incidents: Incident[],
    userId: string | null,
    now: Date,
  ): Promise<IncidentResponseDto[]> {
    const votes = await this.votesService.findFor(
      incidents.map(({ incidentId }) => incidentId),
      userId,
    );
    return incidents.map((incident, i) =>
      toResponse(incident, votes[i], userId, now),
    );
  }

  /**
   * The incident, if the user reported it and it has not ended: 404 if it
   * does not exist, 403 if it is someone else's or official, 409 if ended.
   */
  private async findEditable(
    userId: string,
    incidentId: string,
  ): Promise<Incident> {
    const incident = await this.incidentsRepo.findOneBy({ incidentId });
    if (!incident) {
      throw notFound(incidentId);
    }
    if (incident.userId !== userId) {
      throw new ForbiddenException('Only its author can change an incident');
    }
    if (incidentStatus(incident, new Date()) === IncidentStatus.EXPIRED) {
      throw new ConflictException('The incident has already ended');
    }
    return incident;
  }

  /** The operator of the line and/or the stop. The DTO ensures one is sent. */
  private async resolveAgency(
    routeId: string | undefined,
    stopId: string | undefined,
  ): Promise<string> {
    const route = routeId ? await this.routesRepo.findOneBy({ routeId }) : null;
    if (routeId && !route) {
      throw new NotFoundException(`Line ${routeId} not found`);
    }
    const stop = stopId
      ? await this.stopsRepo.findOneBy({ locationId: stopId })
      : null;
    if (stopId && !stop) {
      throw new NotFoundException(`Stop ${stopId} not found`);
    }
    if (route && stop && route.agencyId !== stop.agencyId) {
      throw new BadRequestException(
        'The line and the stop belong to different operators',
      );
    }
    return (route ?? stop)!.agencyId;
  }
}

function notFound(incidentId: string): NotFoundException {
  return new NotFoundException(`Incident ${incidentId} not found`);
}
