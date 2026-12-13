/** Where the departures of a stop in /departures/summary come from. */
export enum SummaryStatus {
  /** Fresh from OTP: realtime where the operator has it, else timetable. */
  OK = 'OK',
  /** OTP is not reachable: last known timetable, every time theoretical. */
  SCHEDULE_FALLBACK = 'SCHEDULE_FALLBACK',
  /** No timetables for this stop right now: departures is empty. */
  UNAVAILABLE = 'UNAVAILABLE',
}
