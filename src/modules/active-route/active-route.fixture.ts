import type { ActiveStretch } from './interfaces/active-route.interface';
import type { OtpTripCall } from './interfaces/active-route-otp.interface';

// Fixtures for the tests.

/** Monday 14 Dec 2026, 00:00 in Barcelona. */
export const SERVICE_DAY = Date.UTC(2026, 11, 13, 23) / 1000;

/** Instant of that day, e.g. `at(8, 30)`. */
export const at = (hours: number, minutes = 0): Date =>
  new Date((SERVICE_DAY + hours * 3600 + minutes * 60) * 1000);

/** L3 from Sants (08:00) to Diagonal (08:10). */
export const L3: ActiveStretch = {
  sequence: 1,
  lineName: 'L3',
  routeId: 'l3',
  fromStopId: 'sants',
  toStopId: 'diagonal',
  intermediateStopIds: ['espanya'],
  scheduledStartTime: at(8).toISOString(),
  endTime: at(8, 10).toISOString(),
  otp: {
    routeId: 'tmb:l3',
    fromStopId: 'tmb:sants',
    toStopId: 'tmb:diagonal',
    trip: { tripId: 'tmb:trip', serviceDay: SERVICE_DAY },
  },
};

export function call(
  stop: string,
  time: number,
  delay = 0,
  realtimeState = 'UPDATED',
): OtpTripCall {
  return {
    stop: { gtfsId: stop },
    scheduledArrival: time,
    scheduledDeparture: time,
    realtimeArrival: time + delay,
    realtimeDeparture: time + delay,
    realtimeState,
  };
}
