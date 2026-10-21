// A service time is the number of seconds since "noon minus 12 h" of the
// service day in the agency time zone. That is midnight except on the days
// the clocks change, which is why GTFS defines it this way. It can go past
// 86 400 for trips that run after midnight (e.g. 25:10:00).

/** Calendar date (YYYY-MM-DD) of `date` in `timeZone`. */
export function toServiceDate(_date: Date, _timeZone: string): string {
  throw new Error('Not implemented');
}

/**
 * Service dates whose trips can be running at `at`: the previous day and the
 * current one, because a service time can go past 86 400.
 */
export function serviceDatesAt(_at: Date, _timeZone: string): string[] {
  throw new Error('Not implemented');
}

/** Instant of a service time on a service date. */
export function serviceTimeToDate(
  _serviceDate: string,
  _serviceTime: number,
  _timeZone: string,
): Date {
  throw new Error('Not implemented');
}

/**
 * Service time of `date` on `serviceDate`; the inverse of serviceTimeToDate.
 */
export function dateToServiceTime(
  _date: Date,
  _serviceDate: string,
  _timeZone: string,
): number {
  throw new Error('Not implemented');
}
