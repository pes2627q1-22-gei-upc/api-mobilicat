import type { TripUpdate } from './trip-update.interface';
import type { VehiclePosition } from './vehicle-position.interface';

/** Everything a realtime feed returned in one fetch. */
export interface RealtimeSnapshot {
  fetchedAt: Date;
  vehicles: VehiclePosition[];
  tripUpdates: TripUpdate[];
}
