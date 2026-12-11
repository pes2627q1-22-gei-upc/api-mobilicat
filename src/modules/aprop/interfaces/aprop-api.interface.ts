// Wire format of POST /api/v1/congestion/estimate of AProp! (snake_case).
// Only the client uses it; the rest of the API sees congestion.interface.ts.

export interface ApropLocationRequest {
  id: string;
  latitude: number;
  longitude: number;
  /** 1 km when missing or 0, at most 50. */
  radius_km?: number;
}

export interface ApropEstimateRequest {
  timeframe: { start_time: string; end_time: string };
  /** From 1 to 100. */
  locations: ApropLocationRequest[];
}

export interface ApropEstimateResult {
  /** The `id` sent, in the same order as the request. */
  id: string;
  latitude: number;
  longitude: number;
  /** From 0.1 to 1.0, rounded to 2 decimals. */
  congestion_factor: number;
  level: string;
  events_count: number;
}

export interface ApropEstimateResponse {
  results: ApropEstimateResult[];
}

/** Body of every error answer (400, 401, 503, 500). */
export interface ApropErrorResponse {
  error: string;
}
