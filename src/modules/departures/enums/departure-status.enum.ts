/** Realtime state of a call or, in /journeys, of the whole trip. */
export enum DepartureStatus {
  SCHEDULED = 'SCHEDULED',
  /** The trip does not run. */
  CANCELLED = 'CANCELLED',
  /** The trip runs but does not stop here. Only for single calls. */
  SKIPPED = 'SKIPPED',
}
