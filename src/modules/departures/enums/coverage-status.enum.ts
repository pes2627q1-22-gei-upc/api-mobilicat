/** Whether there are timetables for a stop. */
export enum CoverageStatus {
  /** Timetables are loaded: an empty board means there is no service. */
  SUPPORTED = 'SUPPORTED',
  /** No timetables for this stop, e.g. an operator with only a REST API. */
  UNSUPPORTED = 'UNSUPPORTED',
}
