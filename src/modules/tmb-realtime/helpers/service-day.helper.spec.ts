import {
  gtfsDateOf,
  previousGtfsDate,
  serviceDayStart,
  weekdayOf,
} from './service-day.helper';

const TZ = 'Europe/Madrid';

describe('service-day helper', () => {
  it('gives the date in the time zone, not in UTC', () => {
    // 23:30 UTC on 23 Oct is 01:30 on 24 Oct in Barcelona (summer time)
    expect(gtfsDateOf(new Date('2026-10-23T23:30:00Z'), TZ)).toBe('20261024');
  });

  it('goes back one day across months', () => {
    expect(previousGtfsDate('20261101')).toBe('20261031');
  });

  it('knows the day of the week (0 = Monday)', () => {
    expect(weekdayOf('20261023')).toBe(4); // a Friday
  });

  it('starts the service day at local midnight', () => {
    expect(new Date(serviceDayStart('20261023', TZ)).toISOString()).toBe(
      '2026-10-22T22:00:00.000Z', // 00:00 in Barcelona, UTC+2
    );
  });

  it('starts it at noon minus 12 h on the day the clocks change', () => {
    // 25 Oct 2026: clocks go back at 03:00, so noon is 11:00 UTC
    expect(new Date(serviceDayStart('20261025', TZ)).toISOString()).toBe(
      '2026-10-24T23:00:00.000Z',
    );
  });
});
