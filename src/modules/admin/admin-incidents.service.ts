import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  type EntityManager,
  type FindOptionsWhere,
  ILike,
  In,
  Not,
  Repository,
} from 'typeorm';
import { containsPattern } from '../../common/validation/escape-like';
import { ContentReport } from '../../database/entities/community/content-report.entity';
import { Incident } from '../../database/entities/community/incident.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import {
  TDataSource,
  TIncidentValidation,
  TReportReason,
  TReportStatus,
  TReportTarget,
} from '../../database/enums';
import { IncidentStatus } from '../incidents/enums/incident-status.enum';
import {
  incidentStatus,
  statusWhere,
} from '../incidents/helpers/incident-validity.helper';
import { BlocksService } from '../moderation/blocks.service';
import type { ValidateIncidentDto } from './dto/admin-actions.dto';
import { pageWindow } from './dto/admin-page-query.dto';
import { AdminIncidentsQueryDto } from './dto/admin-queries.dto';
import type { AdminIncidentsPageDto } from './dto/admin-responses.dto';
import { lineName, toUserRef } from './helpers/admin-names.helper';

/** Incidents for the panel: an administrator can close or delete any, and
 * confirm or dismiss the ones of the users. */
@Injectable()
export class AdminIncidentsService {
  constructor(
    @InjectRepository(Incident)
    private readonly incidentsRepo: Repository<Incident>,
    @InjectRepository(Stop) private readonly stopsRepo: Repository<Stop>,
    private readonly blocks: BlocksService,
  ) {}

  /** The active ones that the app shows. */
  countActive(): Promise<number> {
    return this.incidentsRepo.count({
      where: statusWhere(IncidentStatus.ACTIVE, new Date()).map((where) => ({
        ...where,
        validation: Not(TIncidentValidation.DISMISSED),
      })),
    });
  }

  /** A page of incidents in a state, the latest first. */
  async findPage(
    query: AdminIncidentsQueryDto,
  ): Promise<AdminIncidentsPageDto> {
    const now = new Date();
    const filter: FindOptionsWhere<Incident> = {};
    if (query.search) {
      filter.description = ILike(containsPattern(query.search));
    }
    if (query.validation) {
      filter.validation = query.validation;
      filter.source = TDataSource.COMMUNITY;
    }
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
        validation: incident.validation,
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

  /**
   * Confirms or dismisses an incident of a user: 409 if it is official. Its
   * pending reports are decided with it. When it is true, only the ones for
   * false information: it can still be offensive.
   */
  async validate(
    adminId: string,
    incidentId: string,
    { validation }: ValidateIncidentDto,
  ): Promise<void> {
    await this.incidentsRepo.manager.transaction(async (manager) => {
      const { affected } = await manager.update(
        Incident,
        { incidentId, source: TDataSource.COMMUNITY },
        { validation },
      );
      if (!affected) {
        if (await manager.existsBy(Incident, { incidentId })) {
          throw new ConflictException('Official incidents are not reviewed');
        }
        throw notFound(incidentId);
      }
      if (validation === TIncidentValidation.DISMISSED) {
        await decideReports(
          manager,
          adminId,
          { targetId: incidentId },
          TReportStatus.RESOLVED,
        );
      } else {
        await decideReports(
          manager,
          adminId,
          { targetId: incidentId, reason: TReportReason.MISINFORMATION },
          TReportStatus.DISMISSED,
        );
      }
    });
  }

  /** Deletes an incident. Its pending reports are left as resolved. */
  async remove(adminId: string, incidentId: string): Promise<void> {
    await this.incidentsRepo.manager.transaction(async (manager) => {
      const { affected } = await manager.delete(Incident, { incidentId });
      if (!affected) {
        throw notFound(incidentId);
      }
      await decideReports(
        manager,
        adminId,
        { targetId: incidentId },
        TReportStatus.RESOLVED,
      );
    });
  }
}

/** Closes the pending reports of an incident. */
async function decideReports(
  manager: EntityManager,
  adminId: string,
  where: Pick<ContentReport, 'targetId'> &
    Partial<Pick<ContentReport, 'reason'>>,
  status: TReportStatus,
): Promise<void> {
  await manager.update(
    ContentReport,
    {
      ...where,
      targetType: TReportTarget.INCIDENT,
      status: TReportStatus.PENDING,
    },
    { status, resolvedAt: new Date(), resolvedById: adminId },
  );
}

function notFound(incidentId: string): NotFoundException {
  return new NotFoundException(`Incident ${incidentId} not found`);
}
