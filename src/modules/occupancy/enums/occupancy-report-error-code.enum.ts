/** `errorCode` of the occupancy report errors. */
export enum OccupancyReportErrorCode {
  /** The user reported the same trip or line in MIN_REPORT_INTERVAL_MS. */
  RATE_LIMITED = 'rate_limited',
}
