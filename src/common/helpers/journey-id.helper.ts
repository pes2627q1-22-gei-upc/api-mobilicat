/** A trip on one service date: what a journeyId identifies. */
export interface JourneyKey {
  tripId: string;
  /** YYYY-MM-DD */
  serviceDate: string;
}

const SERVICE_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// Encodes a tripId
export function encodeJourneyId(tripId: string, serviceDate: string): string {
  return Buffer.from(`${tripId}|${serviceDate}`).toString('base64url');
}

// Returns null if the id is malformed, so the route can answer 404
export function decodeJourneyId(journeyId: string): JourneyKey | null {
  const parts = Buffer.from(journeyId, 'base64url').toString().split('|');
  const [tripId, serviceDate] = parts;
  if (
    parts.length !== 2 ||
    !tripId ||
    !serviceDate ||
    !SERVICE_DATE_PATTERN.test(serviceDate)
  ) {
    return null;
  }
  return { tripId, serviceDate };
}
