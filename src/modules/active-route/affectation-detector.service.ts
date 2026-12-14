import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import { Incident } from '../../database/entities/community/incident.entity';
import { TIncidentValidation } from '../../database/enums';
import { IncidentStatus } from '../incidents/enums/incident-status.enum';
import { statusWhere } from '../incidents/helpers/incident-validity.helper';
import { ActiveRouteOtpService } from './active-route-otp.service';
import { AffectationType } from './enums/affectation-type.enum';
import { affectationsOf } from './helpers/affectations.helper';
import type {
  ActiveStretch,
  RouteAffectation,
} from './interfaces/active-route.interface';

const FROM_OTP: readonly AffectationType[] = [
  AffectationType.CANCELLATION,
  AffectationType.DELAY,
  AffectationType.ALERT,
];

export interface FollowedRoute {
  userId: string;
  stretches: ActiveStretch[];
  affectations: RouteAffectation[];
}

/** Finds what affects the active routes: trips, alerts and incidents. */
@Injectable()
export class AffectationDetector {
  constructor(
    private readonly otp: ActiveRouteOtpService,
    @InjectRepository(Incident)
    private readonly incidentsRepo: Repository<Incident>,
  ) {}

  /**
   * The same routes with what affects them now. If OTP does not answer, they
   * keep what it said the last time, so a warning does not come and go.
   */
  async detect<T extends FollowedRoute>(routes: T[], now: Date): Promise<T[]> {
    const stretches = await this.otp.resolveTrips(
      routes.flatMap((route) => route.stretches),
    );
    const [status, incidents] = await Promise.all([
      this.otp.getStatus(stretches),
      this.findIncidents(stretches, now),
    ]);

    let next = 0;
    return routes.map((route) => {
      const own = stretches.slice(next, (next += route.stretches.length));
      const known = status
        ? []
        : route.affectations.filter(({ type }) => FROM_OTP.includes(type));
      const affectations = affectationsOf(
        own,
        status ?? { calls: new Map(), alerts: new Map() },
        // The user already knows about the ones they reported
        incidents.filter(({ userId }) => userId !== route.userId),
        now.getTime(),
      );
      return {
        ...route,
        stretches: own,
        affectations: [...known, ...affectations],
      };
    });
  }

  private findIncidents(
    stretches: ActiveStretch[],
    now: Date,
  ): Promise<Incident[]> {
    const routeIds = new Set(stretches.map(({ routeId }) => routeId));
    const stopIds = new Set(
      stretches.flatMap(({ fromStopId, toStopId }) => [fromStopId, toStopId]),
    );
    return this.incidentsRepo.find({
      where: statusWhere(IncidentStatus.ACTIVE, now).flatMap((active) =>
        [{ routeId: In([...routeIds]) }, { locationId: In([...stopIds]) }].map(
          (place) => ({
            ...active,
            ...place,
            validation: Not(TIncidentValidation.DISMISSED),
          }),
        ),
      ),
      order: { startsAt: 'ASC' },
    });
  }
}
