/** Fixed data of a vehicle rental (bike sharing) station in OTP. */
export interface OtpRentalStation {
  /** `network:station_id`, e.g. `bicing:1`. */
  stationId: string;
  name: string;
  lat: number;
  lon: number;
  capacity: number | null;
  rentalNetwork: { networkId: string; url: string | null };
}

export interface OtpRentalTypeCount {
  count: number;
  vehicleType: { formFactor: string; propulsionType: string };
}

/** Deep links into the operator's app; each one can be null. */
export interface OtpRentalUris {
  android: string | null;
  ios: string | null;
  web: string | null;
}

export interface OtpRentalCounts {
  total: number;
  byType: OtpRentalTypeCount[];
}

/**
 * Live status of a rental station in OTP, from the GBFS updater. OTP's
 * schema makes every field but stationId nullable, so they are typed so.
 */
export interface OtpRentalStationStatus {
  /** `network:station_id`, e.g. `bicing:1`. */
  stationId: string;
  operative: boolean | null;
  /** False if OTP has no live data for it (only the static feed). */
  realtime: boolean | null;
  allowPickup: boolean | null;
  allowDropoff: boolean | null;
  rentalUris: OtpRentalUris | null;
  availableVehicles: OtpRentalCounts | null;
  availableSpaces: OtpRentalCounts | null;
}
