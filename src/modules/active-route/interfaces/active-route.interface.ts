import type { TIncident } from '../../../database/enums';
import type { AffectationType } from '../enums/affectation-type.enum';

/** The stretch in OpenTripPlanner, to follow its trip. */
export interface StretchOtpIds {
  routeId: string;
  fromStopId: string;
  toStopId: string;
  /**
   * The dated trip. Null when OTP does not know it; missing until OTP answers.
   */
  trip?: { tripId: string; serviceDay: number } | null;
}

/** A public transport stretch of an active route. */
export interface ActiveStretch {
  /** Position in the route, as the client sent it. */
  sequence: number;
  lineName: string;
  routeId: string;
  fromStopId: string;
  toStopId: string;
  intermediateStopIds: string[];
  /** ISO 8601. */
  scheduledStartTime: string;
  endTime: string;
  /** Null when the line or a stop is not in OpenTripPlanner. */
  otp: StretchOtpIds | null;
}

/** Something that affects an active route now. */
export interface RouteAffectation {
  /** Stable while it lasts. */
  id: string;
  type: AffectationType;
  /** `sequence` of the first stretch it affects. */
  sequence: number;
  lineName: string;
  /** Only for DELAY. */
  delaySeconds: number | null;
  /** Only for INCIDENT. */
  incidentType: TIncident | null;
  /** Reviewed by the operator or an administrator. */
  isConfirmed: boolean;
  /** Text of the operator or the user; null for DELAY and CANCELLATION. */
  description: string | null;
}
