/** Where the effective time of a call comes from. */
export enum TimeSource {
  /** Timetable only (stop_times). */
  SCHEDULED = 'SCHEDULED',
  /** The operator's realtime feed. */
  REALTIME = 'REALTIME',
}
