/** How an arrival report was tied to a trip. */
export enum TArrivalMatchMethod {
  /** By line, stop and time: the call expected nearest to the report. */
  TIME = 'TIME',
  /** By the vehicle the user named, through the official feed (phase 2). */
  VEHICLE = 'VEHICLE',
}
