import type {
  OtpAlert,
  OtpItinerary,
  OtpPlace,
} from '../../otp/interfaces/otp-plan.interface';
import { fromOtpId } from '../../otp/otp-id.helper';

/** The OTP ids (`feedId:sourceId`) that an answer of OTP mentions. */
export interface OtpIds {
  agencies: Set<string>;
  routes: Set<string>;
  stops: Set<string>;
  stations: Set<string>;
  /** Trips, with the OTP id of the agency that runs them. */
  trips: { agency: string; trip: string }[];
}

/** A stop of ours. The same OTP stop can be a stop of several agencies. */
export interface StopRef {
  stopId: string;
  agencyId: string;
}

/** The rows of our database for some OTP ids. */
export interface OtpIdRows {
  /** OTP agency id → agency UUID. */
  agencies: Map<string, string>;
  /** OTP route id → route UUID. */
  routes: Map<string, string>;
  /** OTP stop id → our stops for it. */
  stops: Map<string, StopRef[]>;
  /** OTP station id (`network:station_id`) → station UUID. */
  stations: Map<string, string>;
  /** `agencyUuid|trip_id` → trip UUID. */
  trips: Map<string, string>;
}

export function tripKey(agencyId: string, tripSourceId: string): string {
  return `${agencyId}|${tripSourceId}`;
}

/** Route and stop ids the alert names, as OTP ids. */
export function alertEntityIds(alert: OtpAlert): {
  routes: string[];
  stops: string[];
} {
  const routes: string[] = [];
  const stops: string[] = [];
  for (const entity of alert.entities ?? []) {
    switch (entity?.__typename) {
      case 'Route':
        routes.push(entity.gtfsId);
        break;
      case 'Stop':
        stops.push(entity.gtfsId);
        break;
      case 'StopOnRoute':
        routes.push(entity.route.gtfsId);
        stops.push(entity.stop.gtfsId);
        break;
      case 'StopOnTrip':
        stops.push(entity.stop.gtfsId);
        break;
      case 'Pattern':
        routes.push(entity.route.gtfsId);
        break;
    }
  }
  return { routes, stops };
}

/** Every OTP id that the itineraries mention, to look them up at once. */
export function collectOtpIds(itineraries: OtpItinerary[]): OtpIds {
  const ids: OtpIds = {
    agencies: new Set(),
    routes: new Set(),
    stops: new Set(),
    stations: new Set(),
    trips: [],
  };
  const addPlace = (place: OtpPlace) => {
    if (place.stop) ids.stops.add(place.stop.gtfsId);
    const station = place.vehicleRentalStation?.stationId;
    if (station) ids.stations.add(station);
  };

  for (const itinerary of itineraries) {
    for (const leg of itinerary.legs) {
      if (!leg) continue;
      addPlace(leg.from);
      addPlace(leg.to);
      leg.intermediatePlaces?.forEach(addPlace);
      if (leg.agency) ids.agencies.add(leg.agency.gtfsId);
      if (leg.route) ids.routes.add(leg.route.gtfsId);
      if (leg.agency && leg.trip) {
        ids.trips.push({ agency: leg.agency.gtfsId, trip: leg.trip.gtfsId });
      }
      for (const alert of leg.alerts ?? []) {
        if (!alert) continue;
        const { routes, stops } = alertEntityIds(alert);
        routes.forEach((id) => ids.routes.add(id));
        stops.forEach((id) => ids.stops.add(id));
      }
    }
  }
  return ids;
}

/**
 * Turns OTP ids into our UUIDs. An id that is not in our database gives null
 * and is remembered in `missing`, to log them all once.
 */
export class OtpIdLookup {
  readonly missing = new Set<string>();

  constructor(private readonly rows: OtpIdRows) {}

  agencyId(otpId: string): string | null {
    return this.found(this.rows.agencies.get(otpId), `agency ${otpId}`);
  }

  routeId(otpId: string): string | null {
    return this.found(this.rows.routes.get(otpId), `route ${otpId}`);
  }

  /** The stop of `agencyId` if there is one, else any of ours. */
  stopId(otpId: string, agencyId: string | null): string | null {
    const stops = this.rows.stops.get(otpId) ?? [];
    const stop =
      stops.find((candidate) => candidate.agencyId === agencyId) ?? stops[0];
    return this.found(stop?.stopId, `stop ${otpId}`);
  }

  /** Every stop of ours for the OTP stop, of any agency. */
  stopIds(otpId: string): string[] {
    const stops = this.rows.stops.get(otpId) ?? [];
    if (stops.length === 0) this.missing.add(`stop ${otpId}`);
    return stops.map((stop) => stop.stopId);
  }

  stationId(otpId: string): string | null {
    return this.found(this.rows.stations.get(otpId), `station ${otpId}`);
  }

  /**
   * Not remembered in `missing` when absent: trips are not synced from OTP
   * yet, so every one would be.
   */
  tripId(agencyId: string, otpTripId: string): string | null {
    const sourceId = fromOtpId(otpTripId)?.sourceId;
    if (!sourceId) return null;
    return this.rows.trips.get(tripKey(agencyId, sourceId)) ?? null;
  }

  private found(id: string | undefined, what: string): string | null {
    if (id === undefined) {
      this.missing.add(what);
      return null;
    }
    return id;
  }
}
