import type { OtpStoptime } from '../interfaces/otp-stoptime.interface';

/** Seconds from the start of an OTP service day to its noon. */
export const NOON = 12 * 60 * 60;

/** An OTP time (service day + seconds) as a Date. */
export function otpTime(serviceDay: number, seconds: number): Date {
  return new Date((serviceDay + seconds) * 1000);
}

/** Best known departure in seconds since the epoch, as OTP sorts them. */
export function departureOf(stoptime: OtpStoptime): number {
  return (
    stoptime.serviceDay +
    (stoptime.realtime
      ? stoptime.realtimeDeparture
      : stoptime.scheduledDeparture)
  );
}
