import type { Incident } from '../../../database/entities/community/incident.entity';
import { TDataSource, TIncidentValidation } from '../../../database/enums';
import { MAX_DELAY_SECONDS } from '../../delays/delays.constants';
import type { AlertEffect } from '../../routes/enums/alert-effect.enum';
import { alertIdOf } from '../../routes/helpers/alert.mapper';
import { HARMLESS_EFFECTS } from '../../routes/reliability.constants';
import {
  MIN_DELAY_SECONDS,
  STRETCH_MARGIN_MS,
} from '../active-route.constants';
import { AffectationType } from '../enums/affectation-type.enum';
import type {
  ActiveStretch,
  RouteAffectation,
} from '../interfaces/active-route.interface';
import {
  type OtpTripCall,
  type RealtimeStatus,
  type RouteAlert,
  tripKeyOf,
} from '../interfaces/active-route-otp.interface';

export type ActiveIncident = Pick<
  Incident,
  | 'incidentId'
  | 'type'
  | 'routeId'
  | 'locationId'
  | 'userId'
  | 'source'
  | 'validation'
  | 'description'
>;

/** The most serious first. */
const SEVERITY = [
  AffectationType.CANCELLATION,
  AffectationType.DELAY,
  AffectationType.ALERT,
  AffectationType.INCIDENT,
];

const CANCELED = 'CANCELED';

interface TripStatus {
  canceled: boolean;
  delaySeconds: number;
  /** When the user gets off, in milliseconds. */
  endsAt: number;
}

/**
 * How the trip of a stretch goes: its delay where the user gets on until it
 * leaves, and then where the user gets off. Null if it cannot be told.
 */
function tripStatusOf(
  stretch: ActiveStretch,
  calls: OtpTripCall[],
  now: number,
): TripStatus | null {
  const { otp } = stretch;
  if (!otp?.trip) return null;
  const { serviceDay } = otp.trip;
  const start = Date.parse(stretch.scheduledStartTime) / 1000 - serviceDay;
  // By time too: a circular line calls twice at a stop
  const boarding = calls.findIndex(
    ({ stop, scheduledDeparture }) =>
      stop?.gtfsId === otp.fromStopId &&
      scheduledDeparture === Math.floor(start),
  );
  const from = calls[boarding];
  const to = calls
    .slice(boarding + 1)
    .find(({ stop }) => stop?.gtfsId === otp.toStopId);
  if (!from || !to) return null;

  const hasLeft = (serviceDay + from.realtimeDeparture) * 1000 < now;
  return {
    canceled: from.realtimeState === CANCELED || to.realtimeState === CANCELED,
    delaySeconds: hasLeft
      ? to.realtimeArrival - to.scheduledArrival
      : from.realtimeDeparture - from.scheduledDeparture,
    endsAt: (serviceDay + to.realtimeArrival) * 1000,
  };
}

function isActive({ activityPeriods }: RouteAlert, at: number): boolean {
  return (
    activityPeriods.length === 0 ||
    activityPeriods.some(
      ({ start, end }) =>
        (start === null || Date.parse(start) <= at) &&
        (end === null || at <= Date.parse(end)),
    )
  );
}

/** On the line, at a stop of the stretch if the incident says which one. */
function isOnStretch(incident: ActiveIncident, stretch: ActiveStretch) {
  const ends = [stretch.fromStopId, stretch.toStopId];
  if (incident.routeId === null) {
    // Of a whole stop: it only matters where the user gets on or off
    return incident.locationId !== null && ends.includes(incident.locationId);
  }
  return (
    incident.routeId === stretch.routeId &&
    (incident.locationId === null ||
      [...ends, ...stretch.intermediateStopIds].includes(incident.locationId))
  );
}

/**
 * What affects the stretches that the user has not finished yet, the most
 * serious first. The same alert or incident on several stretches counts once.
 */
export function affectationsOf(
  stretches: readonly ActiveStretch[],
  status: RealtimeStatus,
  incidents: readonly ActiveIncident[],
  now: number,
): RouteAffectation[] {
  const found = new Map<string, RouteAffectation>();
  for (const stretch of stretches) {
    const { otp, sequence, lineName } = stretch;
    const trip = otp?.trip
      ? tripStatusOf(stretch, status.calls.get(tripKeyOf(otp.trip)) ?? [], now)
      : null;
    const endsAt = trip?.endsAt ?? Date.parse(stretch.endTime);
    if (endsAt + STRETCH_MARGIN_MS < now) continue;

    const add = (
      id: string,
      type: AffectationType,
      details: Partial<RouteAffectation> = {},
    ) => {
      if (found.has(id)) return;
      found.set(id, {
        id,
        type,
        sequence,
        lineName,
        delaySeconds: null,
        incidentType: null,
        isConfirmed: true,
        description: null,
        ...details,
      });
    };

    if (trip?.canceled) {
      add(`cancellation:${sequence}`, AffectationType.CANCELLATION);
    } else if (
      trip &&
      trip.delaySeconds > MIN_DELAY_SECONDS &&
      trip.delaySeconds <= MAX_DELAY_SECONDS
    ) {
      add(`delay:${sequence}`, AffectationType.DELAY, {
        delaySeconds: trip.delaySeconds,
      });
    }

    const alerts = otp
      ? [otp.routeId, otp.fromStopId, otp.toStopId].flatMap(
          (id) => status.alerts.get(id) ?? [],
        )
      : [];
    for (const alert of alerts) {
      if (
        HARMLESS_EFFECTS.includes(alert.alertEffect as AlertEffect) ||
        !isActive(alert, now)
      ) {
        continue;
      }
      add(`alert:${alertIdOf(alert.id)}`, AffectationType.ALERT, {
        description: alert.alertHeaderText || alert.alertDescriptionText,
      });
    }

    for (const incident of incidents) {
      if (!isOnStretch(incident, stretch)) continue;
      add(`incident:${incident.incidentId}`, AffectationType.INCIDENT, {
        incidentType: incident.type,
        isConfirmed:
          incident.source === TDataSource.OFFICIAL ||
          incident.validation === TIncidentValidation.CONFIRMED,
        description: incident.description,
      });
    }
  }
  return [...found.values()].sort(
    (a, b) => SEVERITY.indexOf(a.type) - SEVERITY.indexOf(b.type),
  );
}
