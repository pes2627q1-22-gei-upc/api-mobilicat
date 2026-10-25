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

export function serviceDatesAt(_at: Date, _timeZone: string): string[] {
  throw new Error('Not implemented');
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
