/** What an administrator decided about a report. */
export enum TReportStatus {
  PENDING = 'PENDING',
  /** The content was removed. */
  RESOLVED = 'RESOLVED',
  /** The content stays. */
  DISMISSED = 'DISMISSED',
}
