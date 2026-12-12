/** Which departures a predicted delay was worked out from. */
export enum DelayBasis {
  /** Same line, stop, day of the week and time band. */
  WEEKDAY_AND_TIME = 'WEEKDAY_AND_TIME',
  /** Same line, stop and time band, any day. */
  TIME = 'TIME',
  /** Same line and stop, at any time. */
  STOP = 'STOP',
}
