import type { OtpAlert } from '../../otp/interfaces/otp-plan.interface';

/** One call of a dated trip. Times are seconds since `serviceDay`. */
export interface OtpTripCall {
  stop: { gtfsId: string } | null;
  scheduledDeparture: number;
  realtimeDeparture: number;
  scheduledArrival: number;
  realtimeArrival: number;
  realtimeState: string;
}

/** What OTP gives to find the trip of a stretch at its first stop. */
export interface OtpDeparture {
  serviceDay: number;
  scheduledDeparture: number;
  trip: { gtfsId: string };
}

export type RouteAlert = Pick<
  OtpAlert,
  | 'id'
  | 'alertEffect'
  | 'alertHeaderText'
  | 'alertDescriptionText'
  | 'activityPeriods'
>;

/** What OTP knows now about the stretches asked for. */
export interface RealtimeStatus {
  /** The calls of each trip, by tripKeyOf. */
  calls: Map<string, OtpTripCall[]>;
  /** The alerts of each line and stop, by OTP id. */
  alerts: Map<string, RouteAlert[]>;
}

export const tripKeyOf = (trip: { tripId: string; serviceDay: number }) =>
  `${trip.tripId}|${trip.serviceDay}`;
