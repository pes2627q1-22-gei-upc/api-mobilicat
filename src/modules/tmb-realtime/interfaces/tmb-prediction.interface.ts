/** A predicted arrival of TMB's realtime API (iTransit), normalized. */
export interface TmbPrediction {
  /** Code of the bus stop or metro station (stop_code in the GTFS). */
  stopCode: string;
  /** Line short name, e.g. `L1` or `V15` (route_short_name in the GTFS). */
  line: string;
  /** Destination shown to passengers, e.g. `Fondo`. */
  destination: string;
  arrival: Date;
  /**
   * Same value for every prediction of one vehicle (`codi_servei` of a
   * metro train). Buses do not have one.
   */
  vehicleId?: string;
}
