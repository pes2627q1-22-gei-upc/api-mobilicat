import { Injectable, Logger } from '@nestjs/common';
import { toServiceDate } from '../../common/helpers/service-time.helper';
import {
  DELAYS_TIME_ZONE,
  MAX_DELAY_SECONDS,
} from '../delays/delays.constants';
import { OtpService } from '../otp/otp.service';
import type { ActiveStretch } from './interfaces/active-route.interface';
import {
  type OtpDeparture,
  type OtpTripCall,
  type RealtimeStatus,
  type RouteAlert,
  tripKeyOf,
} from './interfaces/active-route-otp.interface';

const ITEMS_PER_QUERY = 50;
/** Departures of each line variant in the window where a trip is looked for. */
const DEPARTURES_PER_PATTERN = 60;
/** Some trips leave a bit earlier than planned. */
const EARLY_SECONDS = 10 * 60;

const CALL_FIELDS = `
  stop { gtfsId }
  scheduledDeparture realtimeDeparture
  scheduledArrival realtimeArrival
  realtimeState`;
const ALERT_FIELDS = `
  id alertEffect alertHeaderText alertDescriptionText
  activityPeriods { start end }`;

/** A field of a query, with the variables it needs as [name, type, value]. */
interface QueryItem {
  field: (index: number) => string;
  variables: [name: string, type: string, value: unknown][];
}

/** Follows the trips of the active routes in OpenTripPlanner. */
@Injectable()
export class ActiveRouteOtpService {
  private readonly logger = new Logger(ActiveRouteOtpService.name);

  constructor(private readonly otpService: OtpService) {}

  /**
   * The same stretches with the trip each one takes, the one planned to leave
   * its first stop at that time. A stretch whose trip was already looked for
   * stays as it was; if OTP does not answer, so do all of them.
   */
  async resolveTrips(stretches: ActiveStretch[]): Promise<ActiveStretch[]> {
    const pending = stretches.filter(
      ({ otp }) => otp !== null && otp.trip === undefined,
    );
    if (pending.length === 0) return stretches;

    const answers = await this.ask<{
      stoptimesForPatterns: {
        pattern: { route: { gtfsId: string } };
        stoptimes: OtpDeparture[];
      }[];
    }>(
      pending.map(({ otp, scheduledStartTime }) => ({
        // OTP filters by the realtime departure when there is one
        field: (i) => `stop(id: $id${i}) {
          stoptimesForPatterns(
            startTime: $start${i}
            timeRange: ${EARLY_SECONDS + MAX_DELAY_SECONDS}
            numberOfDepartures: ${DEPARTURES_PER_PATTERN}
          ) {
            pattern { route { gtfsId } }
            stoptimes { serviceDay scheduledDeparture trip { gtfsId } }
          }
        }`,
        variables: [
          ['id', 'String!', otp!.fromStopId],
          ['start', 'Long!', epochSeconds(scheduledStartTime) - EARLY_SECONDS],
        ],
      })),
    );
    if (!answers) return stretches;

    const resolved = new Map<ActiveStretch, ActiveStretch>();
    pending.forEach((stretch, index) => {
      const departure = answers[index]?.stoptimesForPatterns
        .filter(({ pattern }) => pattern.route.gtfsId === stretch.otp!.routeId)
        .flatMap(({ stoptimes }) => stoptimes)
        .find(
          ({ serviceDay, scheduledDeparture }) =>
            serviceDay + scheduledDeparture ===
            epochSeconds(stretch.scheduledStartTime),
        );
      const trip = departure
        ? { tripId: departure.trip.gtfsId, serviceDay: departure.serviceDay }
        : null;
      resolved.set(stretch, { ...stretch, otp: { ...stretch.otp!, trip } });
    });
    return stretches.map((stretch) => resolved.get(stretch) ?? stretch);
  }

  /** How the trips go and the alerts of their lines and stops; null if OTP
   * does not answer. */
  async getStatus(stretches: ActiveStretch[]): Promise<RealtimeStatus | null> {
    const otpIds = stretches.flatMap(({ otp }) => (otp ? [otp] : []));
    const trips = [
      ...new Map(
        otpIds.flatMap(({ trip }) => (trip ? [[tripKeyOf(trip), trip]] : [])),
      ),
    ];
    const routeIds = [...new Set(otpIds.map(({ routeId }) => routeId))];
    const stopIds = [
      ...new Set(otpIds.flatMap((ids) => [ids.fromStopId, ids.toStopId])),
    ];

    const answers = await this.ask<{
      stoptimesForDate?: OtpTripCall[] | null;
      alerts?: (RouteAlert | null)[] | null;
    }>([
      ...trips.map(([, { tripId, serviceDay }]) => ({
        field: (i: number) =>
          `trip(id: $id${i}) { stoptimesForDate(serviceDate: $date${i}) { ${CALL_FIELDS} } }`,
        variables: [
          ['id', 'String!', tripId],
          ['date', 'String', otpDate(serviceDay)],
        ] as QueryItem['variables'],
      })),
      ...[
        ...routeIds.map((id) => ['route', id]),
        ...stopIds.map((id) => ['stop', id]),
      ].map(([kind, id]) => ({
        field: (i: number) =>
          `${kind}(id: $id${i}) { alerts { ${ALERT_FIELDS} } }`,
        variables: [['id', 'String!', id]] as QueryItem['variables'],
      })),
    ]);
    if (!answers) return null;

    return {
      calls: new Map(
        trips.map(([key], i) => [key, answers[i]?.stoptimesForDate ?? []]),
      ),
      alerts: new Map(
        [...routeIds, ...stopIds].map((id, i) => [
          id,
          (answers[trips.length + i]?.alerts ?? []).filter(
            (alert) => alert !== null,
          ),
        ]),
      ),
    };
  }

  /** The answer to each item, in order, or null if any query fails. */
  private async ask<T>(items: QueryItem[]): Promise<(T | null)[] | null> {
    const answers: (T | null)[] = [];
    try {
      for (let at = 0; at < items.length; at += ITEMS_PER_QUERY) {
        const batch = items.slice(at, at + ITEMS_PER_QUERY);
        const variables = batch.flatMap((item, i) =>
          item.variables.map(
            ([name, type, value]) => [`${name}${i}`, type, value] as const,
          ),
        );
        const data = await this.otpService.graphql<Record<string, T | null>>(
          `query ActiveRoutes(${variables
            .map(([name, type]) => `$${name}: ${type}`)
            .join(', ')}) {
            ${batch.map(({ field }, i) => `r${i}: ${field(i)}`).join('\n')}
          }`,
          Object.fromEntries(variables.map(([name, , value]) => [name, value])),
        );
        answers.push(...batch.map((_, i) => data[`r${i}`] ?? null));
      }
      return answers;
    } catch (error) {
      this.logger.warn(`Active routes without realtime: ${String(error)}`);
      return null;
    }
  }
}

const epochSeconds = (iso: string): number =>
  Math.floor(Date.parse(iso) / 1000);

/** YYYYMMDD. At midday, so a change of hour does not move the day. */
const otpDate = (serviceDay: number): string =>
  toServiceDate(
    new Date((serviceDay + 12 * 3600) * 1000),
    DELAYS_TIME_ZONE,
  ).replaceAll('-', '');
