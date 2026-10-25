/** An agency as the OTP GTFS GraphQL API returns it. */
export interface OtpAgency {
  /** `feedId:agency_id`, e.g. `2:2`. Unique across feeds. */
  gtfsId: string;
  name: string;
  url: string;
  /** IANA time zone, e.g. `Europe/Madrid`. */
  timezone: string;
  phone: string | null;
  fareUrl: string | null;
}
