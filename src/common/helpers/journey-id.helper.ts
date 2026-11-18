/** A trip on one service date: what a journeyId identifies. */
export interface JourneyKey {
  /** trip_id in the GTFS feed: trips are not synced from OTP */
  tripSourceId: string;
  /** YYYY-MM-DD */
  serviceDate: string;
}

const SERVICE_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// Encodes a GTFS trip_id and a service date
export function encodeJourneyId(
  tripSourceId: string,
  serviceDate: string,
): string {
  return Buffer.from(`${tripSourceId}|${serviceDate}`).toString('base64url');
}

// Returns null if the id is malformed, so the route can answer 404
export function decodeJourneyId(journeyId: string): JourneyKey | null {
  const value = Buffer.from(journeyId, 'base64url').toString();
  // A trip_id can have | in it (FGC ones do), the date cannot
  const separator = value.lastIndexOf('|');
  const tripSourceId = value.slice(0, separator);
  const serviceDate = value.slice(separator + 1);
  if (separator <= 0 || !SERVICE_DATE_PATTERN.test(serviceDate)) {
    return null;
  }
  return { tripSourceId, serviceDate };
}
