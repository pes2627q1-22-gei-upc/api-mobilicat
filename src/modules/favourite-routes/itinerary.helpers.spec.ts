import { Weekday } from './enums/weekday.enum';
import {
  secondsBetween,
  toLocalTime,
  weekdayColumns,
  weekdaysOf,
} from './itinerary.helpers';

describe('itinerary helpers', () => {
  it('turns OTP times into local time, summer and winter', () => {
    expect(toLocalTime(Date.UTC(2026, 6, 1, 6, 5))).toBe('08:05:00');
    expect(toLocalTime(Date.UTC(2026, 11, 1, 7, 5, 30))).toBe('08:05:30');
    expect(toLocalTime(Date.UTC(2026, 11, 1, 23, 0))).toBe('00:00:00');
  });

  it('counts the seconds between two times', () => {
    expect(secondsBetween(1000, 301_400)).toBe(300);
  });

  it('turns the days into the 7 columns and back', () => {
    const columns = weekdayColumns([Weekday.FRIDAY, Weekday.MONDAY]);

    expect(columns).toEqual({
      monday: true,
      tuesday: false,
      wednesday: false,
      thursday: false,
      friday: true,
      saturday: false,
      sunday: false,
    });
    expect(weekdaysOf(columns)).toEqual([Weekday.MONDAY, Weekday.FRIDAY]);
  });
});
