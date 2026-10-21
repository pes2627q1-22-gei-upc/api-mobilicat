/** A trip on one service date: what a journeyId identifies. */
export interface JourneyKey {
  tripId: string;
  /** YYYY-MM-DD */
  serviceDate: string;
}

/**
 * Opaque id of a dated trip, used by /journeys, the departure boards and the
 * live vehicles. Same key as arrival_observations (trip + service date).
 */
export function encodeJourneyId(_tripId: string, _serviceDate: string): string {
  throw new Error('Not implemented');
}

/** Returns null if the id is malformed, so the route can answer 404. */
export function decodeJourneyId(_journeyId: string): JourneyKey | null {
  throw new Error('Not implemented');
}
