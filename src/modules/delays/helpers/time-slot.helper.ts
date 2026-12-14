import { DELAYS_TIME_ZONE, TIME_BAND_HOURS } from '../delays.constants';

/** Day of the week and time band a departure belongs to. */
export interface TimeSlot {
  /** 1 (Monday) to 7 (Sunday). */
  weekday: number;
  timeBand: number;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const FORMAT = new Intl.DateTimeFormat('en-GB', {
  timeZone: DELAYS_TIME_ZONE,
  weekday: 'short',
  hour: '2-digit',
  hourCycle: 'h23',
});

export function toTimeSlot(date: Date): TimeSlot {
  const parts = FORMAT.formatToParts(date);
  const valueOf = (type: string) =>
    parts.find((part) => part.type === type)!.value;
  return {
    weekday: WEEKDAYS.indexOf(valueOf('weekday')) + 1,
    timeBand: Math.floor(Number(valueOf('hour')) / TIME_BAND_HOURS),
  };
}
