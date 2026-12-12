import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, In, Repository } from 'typeorm';
import { containsPattern } from '../../common/validation/escape-like';
import { ContentReport } from '../../database/entities/community/content-report.entity';
import { Incident } from '../../database/entities/community/incident.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { TReportStatus, TReportTarget } from '../../database/enums';
import { IncidentStatus } from '../incidents/enums/incident-status.enum';
import {
  incidentStatus,
  statusWhere,
} from '../incidents/helpers/incident-validity.helper';
import { BlocksService } from '../moderation/blocks.service';
import { pageWindow } from './dto/admin-page-query.dto';
import { AdminIncidentsQueryDto } from './dto/admin-queries.dto';
import type { AdminIncidentsPageDto } from './dto/admin-responses.dto';
import { lineName, toUserRef } from './helpers/admin-names.helper';

/** Incidents for the panel: an administrator can close or delete any. */
@Injectable()
export class AdminIncidentsService {
  constructor(
    @InjectRepository(Incident)
    private readonly incidentsRepo: Repository<Incident>,
    @InjectRepository(Stop) private readonly stopsRepo: Repository<Stop>,
    private readonly blocks: BlocksService,
  ) {}

  countActive(): Promise<number> {
    return this.incidentsRepo.count({
      where: statusWhere(IncidentStatus.ACTIVE, new Date()),
    });
  }

  /** A page of incidents in a state, the latest first. */
  async findPage(
    query: AdminIncidentsQueryDto,
  ): Promise<AdminIncidentsPageDto> {
    const now = new Date();
    const filter = query.search
      ? { description: ILike(containsPattern(query.search)) }
      : {};
    const [incidents, total] = await this.incidentsRepo.findAndCount({
      // Each OR branch of the state takes the filter too
      where: statusWhere(query.status, now).map((where) => ({
        ...where,
        ...filter,
      })),
      relations: { user: true, route: true },
      order: { startsAt: 'DESC', incidentId: 'ASC' },
      ...pageWindow(query),
    });

    const stopIds = incidents.flatMap(({ locationId }) => locationId ?? []);
    const [stops, blocked] = await Promise.all([
      this.stopsRepo.find({
        select: { locationId: true, stopName: true },
        where: { locationId: In(stopIds) },
      }),
      this.blocks.findBlockedIds(incidents.map(({ userId }) => userId)),
    ]);
    const stopNames = new Map(
      stops.map((stop) => [stop.locationId, stop.stopName]),
    );
    return {
      items: incidents.map((incident) => ({
        incidentId: incident.incidentId,
        type: incident.type,
        source: incident.source,
        status: incidentStatus(incident, now),
        description: incident.description,
        line: lineName(incident.route),
        stop: stopNames.get(incident.locationId ?? '') ?? null,
        author: toUserRef(incident.user, blocked),
        startsAt: incident.startsAt,
        endsAt: incident.endsAt,
        createdAt: incident.createdAt,
      })),
      total,
    };
  }

  /** Ends an incident that is happening now: 409 if it is not. */
  async close(incidentId: string): Promise<void> {
    const incident = await this.incidentsRepo.findOneBy({ incidentId });
    if (!incident) {
      throw notFound(incidentId);
    }
    const now = new Date();
    if (incidentStatus(incident, now) !== IncidentStatus.ACTIVE) {
      throw new ConflictException('The incident is not happening now');
    }
    await this.incidentsRepo.update({ incidentId }, { endsAt: now });
  }

  /** Deletes an incident. Its pending reports are left as resolved. */
  async remove(adminId: string, incidentId: string): Promise<void> {
    await this.incidentsRepo.manager.transaction(async (manager) => {
      const { affected } = await manager.delete(Incident, { incidentId });
      if (!affected) {
        throw notFound(incidentId);
      }
      await manager.update(
        ContentReport,
        {
          targetType: TReportTarget.INCIDENT,
          targetId: incidentId,
          status: TReportStatus.PENDING,
        },
        {
          status: TReportStatus.RESOLVED,
          resolvedAt: new Date(),
          resolvedById: adminId,
        },
      );
    });
  }
}

function notFound(incidentId: string): NotFoundException {
  return new NotFoundException(`Incident ${incidentId} not found`);
}
