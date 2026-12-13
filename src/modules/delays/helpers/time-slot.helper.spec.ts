import { toTimeSlot } from './time-slot.helper';

describe('toTimeSlot', () => {
  it.each([
    // Monday, 08:30 in Barcelona (UTC+1)
    ['2026-12-14T07:30:00Z', { weekday: 1, timeBand: 4 }],
    // Already Sunday in Barcelona
    ['2026-12-12T23:05:00Z', { weekday: 7, timeBand: 0 }],
    // Summer time (UTC+2)
    ['2026-07-04T21:59:00Z', { weekday: 6, timeBand: 11 }],
  ])('%s', (date, slot) => {
    expect(toTimeSlot(new Date(date))).toEqual(slot);
  });
});
