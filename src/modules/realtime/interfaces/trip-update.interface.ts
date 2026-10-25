/** Realtime changes to one call of a trip (GTFS-RT StopTimeUpdate). */
export interface StopTimeUpdate {
  stopSequence: number;
  arrival: Date | null;
  departure: Date | null;
  /** The trip runs but does not stop here. */
  skipped: boolean;
}

/** Realtime changes to one dated trip (GTFS-RT TripUpdate). */
export interface TripUpdate {
  tripId: string;
  serviceDate: string;
  canceled: boolean;
  vehicleIds: string[];
  stopTimeUpdates: StopTimeUpdate[];
  /** When the feed produced the update. */
  timestamp: Date;
}
