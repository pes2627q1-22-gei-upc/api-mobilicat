import type { ScheduledTrip } from '../../../database/entities/user/scheduled-trip.entity';
import { TimePreference, TRecurrence } from '../../../database/enums';
import { WEEKDAYS } from '../../favourite-routes/enums/weekday.enum';
import {
  ROUTE_TIME_ZONE,
  weekdaysOf,
} from '../../favourite-routes/itinerary.helpers';

/** Length of the event of a trip without a known duration. */
export const DEFAULT_EVENT_MINUTES = 30;

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
/** RRULE codes, in the order of WEEKDAYS (from Monday). */
const RRULE_DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'] as const;

interface GoogleEventTime {
  /** Local time, without an offset: `timeZone` gives it. */
  dateTime: string;
  timeZone: string;
}

/** The fields we write of an event of the Google Calendar API. */
export interface GoogleEvent {
  summary: string;
  location: string;
  description: string;
  start: GoogleEventTime;
  end: GoogleEventTime;
  recurrence: string[];
  reminders: { useDefault: boolean; overrides: [] };
  status: 'confirmed';
}

/**
 * Id of the event of a trip. Google lets us choose it (a-v and 0-9), and as
 * it is always the same one a retry never makes a second event.
 */
export function eventIdOf({
  scheduledTripId,
}: Pick<ScheduledTrip, 'scheduledTripId'>): string {
  return scheduledTripId.replaceAll('-', '');
}

/**
 * The event of a trip, from leaving to arriving. A weekly trip is a single
 * event that repeats.
 */
export function toGoogleEvent(trip: ScheduledTrip): GoogleEvent {
  // Wall clock arithmetic: UTC has no clock changes
  const day = firstDay(trip);
  const time = day + minutesOf(trip.time) * MINUTE_MS;
  const length = (trip.durationMinutes ?? DEFAULT_EVENT_MINUTES) * MINUTE_MS;
  const start =
    trip.timeMode === TimePreference.ARRIVE_BY ? time - length : time;
  // Arriving soon after midnight means leaving the day before
  const shift = Math.floor((start - day) / DAY_MS);

  return {
    summary: trip.name,
    location: trip.destinationName,
    description: `${trip.originName} → ${trip.destinationName}\nMobiliCat`,
    start: toEventTime(start),
    end: toEventTime(start + length),
    recurrence:
      trip.recurrence === TRecurrence.WEEKLY
        ? [`RRULE:FREQ=WEEKLY;BYDAY=${rruleDays(trip, shift)}`]
        : [],
    // The app already notifies before leaving
    reminders: { useDefault: false, overrides: [] },
    // Brings it back if the user had deleted it in Google
    status: 'confirmed',
  };
}

/** First day of the trip, at 00:00, in milliseconds. */
function firstDay(trip: ScheduledTrip): number {
  const start = Date.parse(`${trip.startDate}T00:00:00Z`);
  if (trip.recurrence === TRecurrence.ONCE) return start;
  // Google always counts the start as one of the repetitions
  const days = weekdaysOf(trip);
  for (let day = start; day < start + 7 * DAY_MS; day += DAY_MS) {
    // From Monday (0) to Sunday (6)
    const weekday = WEEKDAYS[(new Date(day).getUTCDay() + 6) % 7];
    if (days.includes(weekday)) return day;
  }
  return start;
}

function rruleDays(trip: ScheduledTrip, shift: number): string {
  return weekdaysOf(trip)
    .map((weekday) => RRULE_DAYS[(WEEKDAYS.indexOf(weekday) + shift + 7) % 7])
    .join(',');
}

function minutesOf(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function toEventTime(wallClock: number): GoogleEventTime {
  return {
    dateTime: new Date(wallClock).toISOString().slice(0, 19),
    timeZone: ROUTE_TIME_ZONE,
  };
}
