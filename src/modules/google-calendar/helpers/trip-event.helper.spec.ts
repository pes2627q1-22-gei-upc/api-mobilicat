import type { ScheduledTrip } from '../../../database/entities/user/scheduled-trip.entity';
import { TimePreference, TRecurrence } from '../../../database/enums';
import { eventIdOf, toGoogleEvent } from './trip-event.helper';

// 2026-12-14 is a Monday
const trip = (changes: Partial<ScheduledTrip> = {}): ScheduledTrip =>
  ({
    scheduledTripId: 'f0000000-0000-4000-8000-000000000001',
    name: 'Feina',
    originName: 'Plaça Catalunya',
    destinationName: 'Campus Nord',
    timeMode: TimePreference.ARRIVE_BY,
    time: '09:00:00',
    startDate: '2026-12-14',
    recurrence: TRecurrence.WEEKLY,
    monday: true,
    tuesday: false,
    wednesday: true,
    thursday: false,
    friday: false,
    saturday: false,
    sunday: false,
    durationMinutes: 35,
    ...changes,
  }) as ScheduledTrip;

const at = (dateTime: string) => ({ dateTime, timeZone: 'Europe/Madrid' });

describe('toGoogleEvent', () => {
  it('makes one event that repeats, ending at the arrival', () => {
    expect(toGoogleEvent(trip())).toEqual({
      summary: 'Feina',
      location: 'Campus Nord',
      description: 'Plaça Catalunya → Campus Nord\nMobiliCat',
      start: at('2026-12-14T08:25:00'),
      end: at('2026-12-14T09:00:00'),
      recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=MO,WE'],
      reminders: { useDefault: false, overrides: [] },
      status: 'confirmed',
    });
  });

  it('starts at the departure, and lasts half an hour if not known', () => {
    const event = toGoogleEvent(
      trip({
        recurrence: TRecurrence.ONCE,
        timeMode: TimePreference.DEPART_AT,
        // As a trip just created has it
        time: '23:45',
        durationMinutes: null,
      }),
    );

    expect(event).toMatchObject({
      start: at('2026-12-14T23:45:00'),
      end: at('2026-12-15T00:15:00'),
      recurrence: [],
    });
  });

  it.each([
    ['2026-12-15', '2026-12-16'],
    ['2026-12-17', '2026-12-21'],
  ])('moves a start on %s to its first weekday, %s', (startDate, first) => {
    expect(toGoogleEvent(trip({ startDate })).start).toEqual(
      at(`${first}T08:25:00`),
    );
  });

  it('repeats the day before if it leaves before midnight', () => {
    const event = toGoogleEvent(trip({ time: '00:10:00' }));

    expect(event).toMatchObject({
      start: at('2026-12-13T23:35:00'),
      end: at('2026-12-14T00:10:00'),
      recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=SU,TU'],
    });
  });

  it('keeps the local time on the day the clocks change', () => {
    const event = toGoogleEvent(
      trip({ recurrence: TRecurrence.ONCE, startDate: '2027-03-28' }),
    );

    expect(event.start).toEqual(at('2027-03-28T08:25:00'));
  });
});

describe('eventIdOf', () => {
  it('is always the same and has only characters Google accepts', () => {
    const id = eventIdOf(trip());

    expect(id).toBe('f0000000000040008000000000000001');
    expect(id).toMatch(/^[a-v0-9]{5,1024}$/);
  });
});
