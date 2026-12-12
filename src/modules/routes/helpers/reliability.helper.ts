import type { Incident } from '../../../database/entities/community/incident.entity';
import {
  TDataSource,
  TIncidentValidation,
  TRoute,
} from '../../../database/enums';
import { ON_TIME_SECONDS } from '../../delays/delays.constants';
import { median } from '../../delays/helpers/median.helper';
import type { AlertResponseDto } from '../dto/alert-response.dto';
import type {
  ReliabilityFactorResponseDto,
  ReliabilityResponseDto,
} from '../dto/reliability-response.dto';
import type {
  StretchResponseDto,
  TransitStretchResponseDto,
} from '../dto/stretch-response.dto';
import { ReliabilityFactor, ReliabilityLevel } from '../enums/reliability.enum';
import { StretchMode } from '../enums/stretch-mode.enum';
import {
  ALERT_PENALTY,
  CONFIRMED_INCIDENT_PENALTY,
  HARMLESS_EFFECTS,
  HIGH_SCORE,
  MARGIN_PENALTIES,
  MAX_INCIDENTS_PENALTY,
  MAX_MARGIN_PENALTY,
  MAX_TRANSFERS_PENALTY,
  MEDIUM_SCORE,
  PENALTY_PER_TRANSFER,
  PUNCTUALITY_PENALTY,
  SERIOUS_ALERT_PENALTY,
  SERIOUS_EFFECTS,
  SUBWAY_MARGIN_WEIGHT,
  UNCONFIRMED_INCIDENT_PENALTY,
  VAGUE_ALERT_PENALTY,
  VAGUE_EFFECTS,
} from '../reliability.constants';
import { secondsBetween } from './time.helper';

export type RouteIncident = Pick<
  Incident,
  | 'incidentId'
  | 'routeId'
  | 'locationId'
  | 'source'
  | 'validation'
  | 'startsAt'
  | 'endsAt'
>;

/** Past delays of the line at the boarding stop, or null with too few. */
export type DelaysOf = (
  stretch: TransitStretchResponseDto,
) => readonly number[] | null;

const isTransit = (
  stretch: StretchResponseDto,
): stretch is TransitStretchResponseDto =>
  stretch.mode === StretchMode.PUBLIC_TRANSPORT;

/** The line that is late most often says how much to trust the route. */
function punctuality(
  transit: TransitStretchResponseDto[],
  delaysOf: DelaysOf,
): ReliabilityFactorResponseDto {
  const shares = transit.flatMap((stretch) => {
    const delays = delaysOf(stretch);
    if (!delays?.length) return [];
    const onTime = delays.filter(
      (delay) => delay >= ON_TIME_SECONDS.min && delay <= ON_TIME_SECONDS.max,
    );
    return [onTime.length / delays.length];
  });
  const worst = shares.length > 0 ? Math.min(...shares) : null;
  return {
    factor: ReliabilityFactor.PUNCTUALITY,
    value: worst === null ? null : Math.round(worst * 100),
    penalty: worst === null ? 0 : Math.round((1 - worst) * PUNCTUALITY_PENALTY),
  };
}

function transferMargin(
  stretches: StretchResponseDto[],
  delaysOf: DelaysOf,
): ReliabilityFactorResponseDto {
  let tightest: number | null = null;
  let penalty = 0;
  let previous: TransitStretchResponseDto | null = null;
  let walking = 0;
  for (const stretch of stretches) {
    if (!isTransit(stretch)) {
      walking += stretch.durationSeconds;
      continue;
    }
    if (previous) {
      // Live times already include the delay
      const delays = previous.realtime ? null : delaysOf(previous);
      const usualDelay = delays?.length ? Math.max(0, median(delays)) : 0;
      const margin = Math.max(
        0,
        secondsBetween(previous.endTime, stretch.startTime) -
          walking -
          usualDelay,
      );
      tightest = tightest === null ? margin : Math.min(tightest, margin);
      const lost =
        MARGIN_PENALTIES.find(({ below }) => margin < below)?.penalty ?? 0;
      penalty +=
        stretch.transitMode === TRoute.SUBWAY
          ? lost * SUBWAY_MARGIN_WEIGHT
          : lost;
    }
    previous = stretch;
    walking = 0;
  }
  return {
    factor: ReliabilityFactor.TRANSFER_MARGIN,
    value: tightest,
    penalty: Math.min(Math.round(penalty), MAX_MARGIN_PENALTY),
  };
}

/** Every stop of the stretch, the ones it only passes through included. */
const stopIdsOf = (stretch: TransitStretchResponseDto): (string | null)[] => [
  stretch.from.stopId,
  ...stretch.intermediateStops.map(({ stopId }) => stopId),
  stretch.to.stopId,
];

/** Whether an incident is on the stretch while the user travels on it. */
function affects(
  incident: RouteIncident,
  stretch: TransitStretchResponseDto,
): boolean {
  if (
    incident.startsAt.getTime() > Date.parse(stretch.endTime) ||
    (incident.endsAt &&
      incident.endsAt.getTime() < Date.parse(stretch.startTime))
  ) {
    return false;
  }
  if (incident.routeId && incident.routeId !== stretch.routeId) return false;
  if (!incident.locationId) return incident.routeId !== null;
  // One of the line at a stop matters even if the user only passes through
  const stopIds = incident.routeId
    ? stopIdsOf(stretch)
    : [stretch.from.stopId, stretch.to.stopId];
  return stopIds.includes(incident.locationId);
}

function alertPenalty(
  { effect, stopIds }: AlertResponseDto,
  stretch: TransitStretchResponseDto,
): number {
  if (HARMLESS_EFFECTS.includes(effect)) return 0;
  // At other stops of the line, like works on a bus line that last months
  const stops = stopIdsOf(stretch);
  if (stopIds.length > 0 && !stopIds.some((id) => stops.includes(id))) {
    return 0;
  }
  if (SERIOUS_EFFECTS.includes(effect)) return SERIOUS_ALERT_PENALTY;
  return VAGUE_EFFECTS.includes(effect) ? VAGUE_ALERT_PENALTY : ALERT_PENALTY;
}

function incidentsFactor(
  transit: TransitStretchResponseDto[],
  incidents: readonly RouteIncident[],
): ReliabilityFactorResponseDto {
  // By id: the same alert comes in every stretch it affects
  const penalties = new Map<string, number>();
  for (const stretch of transit) {
    for (const alert of stretch.alerts) {
      const penalty = alertPenalty(alert, stretch);
      if (penalty > 0) penalties.set(`alert:${alert.id}`, penalty);
    }
  }
  for (const incident of incidents) {
    if (incident.validation === TIncidentValidation.DISMISSED) continue;
    if (!transit.some((stretch) => affects(incident, stretch))) continue;
    penalties.set(
      `incident:${incident.incidentId}`,
      incident.source === TDataSource.OFFICIAL ||
        incident.validation === TIncidentValidation.CONFIRMED
        ? CONFIRMED_INCIDENT_PENALTY
        : UNCONFIRMED_INCIDENT_PENALTY,
    );
  }
  const total = [...penalties.values()].reduce((sum, value) => sum + value, 0);
  return {
    factor: ReliabilityFactor.INCIDENTS,
    value: penalties.size,
    penalty: Math.min(total, MAX_INCIDENTS_PENALTY),
  };
}

/**
 * Reliability index of a route. Null without public transport: nothing it
 * measures applies.
 */
export function reliabilityOf(
  stretches: StretchResponseDto[],
  delaysOf: DelaysOf,
  incidents: readonly RouteIncident[],
): ReliabilityResponseDto | null {
  const transit = stretches.filter(isTransit);
  if (transit.length === 0) return null;

  const transfers = transit.length - 1;
  const factors: ReliabilityFactorResponseDto[] = [
    punctuality(transit, delaysOf),
    {
      factor: ReliabilityFactor.TRANSFERS,
      value: transfers,
      penalty: Math.min(
        transfers * PENALTY_PER_TRANSFER,
        MAX_TRANSFERS_PENALTY,
      ),
    },
    transferMargin(stretches, delaysOf),
    incidentsFactor(transit, incidents),
  ];
  const lost = factors.reduce((sum, { penalty }) => sum + penalty, 0);
  const score = Math.max(0, 100 - lost);
  return {
    score,
    level:
      score >= HIGH_SCORE
        ? ReliabilityLevel.HIGH
        : score >= MEDIUM_SCORE
          ? ReliabilityLevel.MEDIUM
          : ReliabilityLevel.LOW,
    factors,
  };
}
