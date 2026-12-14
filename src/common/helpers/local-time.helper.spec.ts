import { toLocalTime } from './local-time.helper';

describe('toLocalTime', () => {
  it.each([
    // Monday in winter and in summer, and past midnight in Madrid only
    ['2026-12-14T07:30:00Z', { date: '2026-12-14', weekday: 1, minute: 510 }],
    ['2026-07-13T06:30:00Z', { date: '2026-07-13', weekday: 1, minute: 510 }],
    ['2026-12-12T23:05:00Z', { date: '2026-12-13', weekday: 0, minute: 5 }],
  ])('reads %s in Madrid', (at, expected) => {
    expect(toLocalTime(new Date(at), 'Europe/Madrid')).toEqual(expected);
  });
});
