/** Whether an arrival report is in the community GTFS-RT feed. */
export enum TArrivalReportStatus {
  /** Fewer than ARRIVAL_REPORTS_MIN_REPORTS reports of its call so far. */
  PENDING = 'PENDING',
  /** Its call has enough reports: OTP gets it. */
  PUBLISHED = 'PUBLISHED',
}
