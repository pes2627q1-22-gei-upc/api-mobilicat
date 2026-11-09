const DAY_MS = 24 * 60 * 60 * 1000;

// Calendar date (YYYY-MM-DD) of `date` in `timeZone`
export function toServiceDate(date: Date, timeZone: string): string {
  // The en-CA locale writes dates as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

// Service dates whose trips can be running at `at`, oldest first: the day
// before (trips past midnight, e.g. 25:10:00) and the day of `at`
export function serviceDatesAt(at: Date, timeZone: string): string[] {
  const today = toServiceDate(at, timeZone);
  const [year, month, day] = today.split('-').map(Number);
  const yesterday = new Date(Date.UTC(year, month - 1, day) - DAY_MS)
    .toISOString()
    .slice(0, 10);
  return [yesterday, today];
}

// Instant of a service time on a service date.
export function serviceTimeToDate(
  _serviceDate: string,
  _serviceTime: number,
  _timeZone: string,
): Date {
  throw new Error('Not implemented');
}

// Service time of `date` on `serviceDate`; the inverse of serviceTimeToDate.

export function dateToServiceTime(
  _date: Date,
  _serviceDate: string,
  _timeZone: string,
): number {
  throw new Error('Not implemented');
}
