import { serviceDatesAt, toServiceDate } from './service-time.helper';

const TZ = 'Europe/Madrid';

describe('service-time helper', () => {
  it('gives the date in the time zone, not in UTC', () => {
    // 23:30 UTC on 23 Oct is 01:30 on 24 Oct in Barcelona (summer time)
    expect(toServiceDate(new Date('2026-10-23T23:30:00Z'), TZ)).toBe(
      '2026-10-24',
    );
  });

  it('gives the day before and the day as the service dates at an instant', () => {
    expect(serviceDatesAt(new Date('2026-10-29T21:30:00Z'), TZ)).toEqual([
      '2026-10-28',
      '2026-10-29',
    ]);
  });

  it('goes back one day across months and years', () => {
    // 23:30 UTC on 31 Dec is already 1 Jan in Barcelona
    expect(serviceDatesAt(new Date('2026-12-31T23:30:00Z'), TZ)).toEqual([
      '2026-12-31',
      '2027-01-01',
    ]);
    expect(serviceDatesAt(new Date('2026-03-01T10:00:00Z'), TZ)).toEqual([
      '2026-02-28',
      '2026-03-01',
    ]);
  });
});
