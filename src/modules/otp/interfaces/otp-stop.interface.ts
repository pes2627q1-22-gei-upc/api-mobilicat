/** A stop (or platform) as the OTP GTFS GraphQL API returns it. */
export interface OtpStop {
  /** `feedId:stop_id`, e.g. `2:PC1`. */
  gtfsId: string;
  code: string | null;
  name: string;
  desc: string | null;
  lat: number | null;
  lon: number | null;
  wheelchairBoarding: 'POSSIBLE' | 'NOT_POSSIBLE' | 'NO_INFORMATION' | null;
}
