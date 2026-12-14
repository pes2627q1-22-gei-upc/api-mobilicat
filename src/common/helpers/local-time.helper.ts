import { toServiceDate } from './service-time.helper';

export interface LocalTime {
  /** YYYY-MM-DD. */
  date: string;
  /** 0 is Sunday, as in Date.getDay(). */
  weekday: number;
  /** Minutes since midnight. */
  minute: number;
}

/** The date and the time on the clock of `timeZone` at `at`. */
export function toLocalTime(at: Date, timeZone: string): LocalTime {
  const date = toServiceDate(at, timeZone);
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(at);
  const [hours, minutes] = clock.split(':').map(Number);
  return {
    date,
    weekday: new Date(`${date}T00:00:00Z`).getUTCDay(),
    minute: hours * 60 + minutes,
  };
}
