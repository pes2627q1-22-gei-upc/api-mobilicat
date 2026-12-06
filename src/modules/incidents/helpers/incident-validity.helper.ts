import { BadRequestException } from '@nestjs/common';
import {
  type FindOptionsWhere,
  IsNull,
  LessThanOrEqual,
  MoreThan,
} from 'typeorm';
import type { Incident } from '../../../database/entities/community/incident.entity';
import { IncidentStatus } from '../enums/incident-status.enum';
import {
  DEFAULT_INCIDENT_DURATION_MS,
  MAX_INCIDENT_DURATION_MS,
  MAX_INCIDENT_START_FUTURE_MS,
  MAX_INCIDENT_START_PAST_MS,
} from '../incidents.constants';

type IncidentDates = Pick<Incident, 'startsAt' | 'endsAt'>;

/**
 * State of an incident at `now`. Without an end (only official incidents), it
 * lasts until it is closed. The end is exclusive: at `endsAt` it has ended.
 */
export function incidentStatus(
  { startsAt, endsAt }: IncidentDates,
  now: Date,
): IncidentStatus {
  if (startsAt > now) {
    return IncidentStatus.SCHEDULED;
  }
  if (endsAt !== null && endsAt <= now) {
    return IncidentStatus.EXPIRED;
  }
  return IncidentStatus.ACTIVE;
}

/**
 * Conditions of a TypeORM `find` for the incidents in a state at `now`, the
 * same rules as incidentStatus. An array is an OR of its items.
 */
export function statusWhere(
  status: IncidentStatus,
  now: Date,
): FindOptionsWhere<Incident>[] {
  switch (status) {
    case IncidentStatus.SCHEDULED:
      return [{ startsAt: MoreThan(now) }];
    case IncidentStatus.ACTIVE:
      return [
        { startsAt: LessThanOrEqual(now), endsAt: IsNull() },
        { startsAt: LessThanOrEqual(now), endsAt: MoreThan(now) },
      ];
    case IncidentStatus.EXPIRED:
      return [{ endsAt: LessThanOrEqual(now) }];
  }
}

/**
 * Checks the end of an incident reported by a user: after its start, and at
 * most MAX_INCIDENT_DURATION_MS later. 400 otherwise.
 */
export function assertValidEnd(startsAt: Date, endsAt: Date): void {
  if (endsAt <= startsAt) {
    throw new BadRequestException('endsAt must be after startsAt');
  }
  if (endsAt.getTime() - startsAt.getTime() > MAX_INCIDENT_DURATION_MS) {
    throw new BadRequestException(
      `An incident can last at most ${hours(MAX_INCIDENT_DURATION_MS)} h`,
    );
  }
}

/**
 * Validity period of a new incident reported by a user, from the dates it
 * sent (ISO strings with an offset, already validated by the DTO):
 *
 * - `startsAt`: now by default. From MAX_INCIDENT_START_PAST_MS ago to
 *   MAX_INCIDENT_START_FUTURE_MS from now.
 * - `endsAt`: DEFAULT_INCIDENT_DURATION_MS after the start by default, so a
 *   forgotten incident does not stay active forever. See assertValidEnd.
 *
 * 400 when a date is out of those limits.
 */
export function resolveValidity(
  dates: { startsAt?: string; endsAt?: string },
  now: Date,
): { startsAt: Date; endsAt: Date } {
  const startsAt = dates.startsAt ? new Date(dates.startsAt) : now;
  if (startsAt.getTime() < now.getTime() - MAX_INCIDENT_START_PAST_MS) {
    throw new BadRequestException(
      `startsAt can be at most ${hours(MAX_INCIDENT_START_PAST_MS)} h ago`,
    );
  }
  if (startsAt.getTime() > now.getTime() + MAX_INCIDENT_START_FUTURE_MS) {
    throw new BadRequestException(
      `startsAt can be at most ${hours(MAX_INCIDENT_START_FUTURE_MS)} h ahead`,
    );
  }
  const endsAt = dates.endsAt
    ? new Date(dates.endsAt)
    : new Date(startsAt.getTime() + DEFAULT_INCIDENT_DURATION_MS);
  assertValidEnd(startsAt, endsAt);
  return { startsAt, endsAt };
}

function hours(ms: number): number {
  return ms / (60 * 60 * 1000);
}
