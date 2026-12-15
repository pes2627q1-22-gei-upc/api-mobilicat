/** A pattern: the stops, in order, that a group of trips of a route share. */
export interface OtpPattern {
  /** GTFS direction_id, or -1 when the feed does not give one. */
  directionId: number | null;
  headsign: string | null;
  trips: { gtfsId: string }[];
  stops: {
    gtfsId: string;
    name?: string | null;
    lat?: number | null;
    lon?: number | null;
  }[];
  patternGeometry?: { points: string | null } | null;
}
