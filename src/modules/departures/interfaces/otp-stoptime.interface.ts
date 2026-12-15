/** A call of a trip at a stop, as stoptimesForPatterns returns it. */
export interface OtpStoptime {
  serviceDay: number;
  scheduledArrival: number;
  scheduledDeparture: number;
  realtimeArrival: number;
  realtimeDeparture: number;
  realtime: boolean;
  realtimeState: 'SCHEDULED' | 'UPDATED' | 'CANCELED' | 'ADDED' | 'MODIFIED';
  stopPosition: number;
  headsign: string | null;
  trip: {
    gtfsId: string;
    /** "0", "1", or null when the feed gives no direction_id. */
    directionId: string | null;
    tripHeadsign: string | null;
  };
}

/** The next departures of one pattern (a variant of a line) at the stop. */
export interface OtpPatternStoptimes {
  pattern: {
    route: { gtfsId: string };
    /** In order: the last one is where the pattern ends. */
    stops?: { name: string }[] | null;
  };
  stoptimes: OtpStoptime[];
}
