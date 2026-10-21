/** Position after the last call of a page, and the filters it was made with. */
export interface DepartureCursor {
  serviceDate: string;
  departureTime: number;
  tripId: string;
  /** Hash of the query filters: a cursor reused with others is rejected. */
  filtersHash: string;
}

/** Opaque, URL-safe value for `nextCursor`. */
export function encodeDepartureCursor(_cursor: DepartureCursor): string {
  throw new Error('Not implemented');
}

/** Returns null if the cursor is malformed, so the route can answer 400. */
export function decodeDepartureCursor(_value: string): DepartureCursor | null {
  throw new Error('Not implemented');
}
