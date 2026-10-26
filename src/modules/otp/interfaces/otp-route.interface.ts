import type { OtpStop } from './otp-stop.interface';

/** A route (line) as the OTP GTFS GraphQL API returns it, with its stops. */
export interface OtpRoute {
  /** `feedId:route_id`, e.g. `2:L6`. */
  gtfsId: string;
  shortName: string | null;
  longName: string | null;
  /** OTP TransitMode, e.g. `BUS`, `RAIL`, `SUBWAY`. */
  mode: string;
  /** Hex RRGGBB without `#`, e.g. `0098DB`. */
  color: string | null;
  textColor: string | null;
  desc: string | null;
  /** Every stop that any pattern of the route calls at. */
  stops: OtpStop[];
}
