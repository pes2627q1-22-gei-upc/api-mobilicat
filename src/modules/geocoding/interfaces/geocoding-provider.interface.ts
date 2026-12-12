import type { GeocodingResultType } from '../enums/geocoding-result-type.enum';

/** Injection token of the active GeocodingProvider. */
export const GEOCODING_PROVIDER = Symbol('GEOCODING_PROVIDER');

export interface GeocodingPoint {
  lat: number;
  lon: number;
}

export interface GeocodingTextQuery {
  /** Text typed by the user, already sanitised. */
  text: string;
  /** Results near this point rank higher, and carry their distance. */
  focus?: GeocodingPoint;
  /** Most results to return. */
  limit: number;
  /** Only results of these types; every type when it is missing. */
  types?: readonly GeocodingResultType[];
}

export interface GeocodingReverseQuery {
  point: GeocodingPoint;
  /** Meters around the point to look in. */
  radius: number;
  limit: number;
  types?: readonly GeocodingResultType[];
}

/** A result in our format, the same whatever the provider. */
export interface GeocodingResult {
  /** Opaque; for the client to key list items, not stable over time. */
  id: string;
  type: GeocodingResultType;
  /** Short name: `Carrer de Mallorca 401`, `la Sagrada Família`. */
  name: string;
  /** Full text to display: `Carrer de Mallorca 401, Barcelona`. */
  label: string;
  municipality: string | null;
  postalCode: string | null;
  lon: number;
  lat: number;
  /** Meters to the focus point (search) or to the point (reverse). */
  distance?: number;
}

/**
 * A geocoder behind /geocoding. Each implementation maps its provider's
 * requests and responses to these types, so the rest of the module never sees
 * provider field names. Failures of the provider are thrown as a 503.
 */
export interface GeocodingProvider {
  /** Text the client must show under the results (licence of the data). */
  readonly attribution: string;
  /** Suggestions while the user types: fast, fewer results. */
  autocomplete(query: GeocodingTextQuery): Promise<GeocodingResult[]>;
  /** Full search, when the user submits the text. */
  search(query: GeocodingTextQuery): Promise<GeocodingResult[]>;
  /** Places at or near a point, nearest first. */
  reverse(query: GeocodingReverseQuery): Promise<GeocodingResult[]>;
}
