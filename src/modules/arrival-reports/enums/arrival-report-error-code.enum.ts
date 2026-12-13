/** `errorCode` of the arrival report errors that the app tells apart. */
export enum ArrivalReportErrorCode {
  /** The line does not call at the stop. */
  ROUTE_NOT_AT_STOP = 'route_not_at_stop',
  /** The agency of the line has no community realtime (yet). */
  AGENCY_NOT_SUPPORTED = 'agency_not_supported',
  /** No vehicle of the line was expected at the stop around now. */
  NO_MATCHING_TRIP = 'no_matching_trip',
  /** The user already reported that vehicle at that stop. */
  ALREADY_REPORTED = 'already_reported',
  /** Over RATE_LIMIT_MAX reports in RATE_LIMIT_WINDOW_MS. */
  RATE_LIMITED = 'rate_limited',
}
