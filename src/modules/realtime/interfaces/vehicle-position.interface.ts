import type { Point } from 'geojson';
import type { VehicleStopStatus } from '../enums/vehicle-stop-status.enum';

/**
 * A vehicle position normalized from its feed (GTFS-RT VehiclePosition or
 * an operator API), with the feed ids already mapped to ours.
 */
export interface VehiclePosition {
  /** Id in the feed; not a UUID. */
  vehicleId: string;
  agencyId: string;
  label: string | null;
  /** Null when the feed trip is not in our schedule. */
  tripId: string | null;
  routeId: string | null;
  /** Service date (YYYY-MM-DD) of the trip being run. */
  serviceDate: string | null;
  directionId: boolean | null;
  position: Point;
  /** Degrees clockwise from north. */
  bearing: number | null;
  /** m/s */
  speed: number | null;
  currentStopId: string | null;
  currentStopSequence: number | null;
  currentStatus: VehicleStopStatus | null;
  /** When the feed measured the position. */
  timestamp: Date;
}
