import { TFrequentPlace, TimePreference } from '../../../database/enums';
import { findPatterns, type PatternRecord } from './trip-patterns.helper';

// Monday, 08:00 in Madrid
const NOW = new Date('2026-12-14T07:00:00Z');

const trip = (
  plannedAt: string,
  change: Partial<PatternRecord> = {},
): PatternRecord => ({
  originName: 'Casa',
  originLat: 41.387,
  originLon: 2.17,
  destinationName: 'Feina',
  destinationType: TFrequentPlace.WORK,
  destinationLat: 41.4,
  destinationLon: 2.19,
  timeMode: TimePreference.DEPART_AT,
  plannedAt: new Date(plannedAt),
  ...change,
});

// Mondays and Wednesdays of two weeks, around 08:30. The newest first
const commute = (change?: Partial<PatternRecord>) => [
  trip('2026-12-09T07:32:00Z', change),
  trip('2026-12-07T07:28:00Z', change),
  trip('2026-12-02T07:41:00Z', change),
  trip('2026-11-30T07:31:00Z', change),
];

describe('findPatterns', () => {
  it('finds the trip made the same weekdays at the same time', () => {
    expect(findPatterns(commute(), NOW)).toEqual([
      {
        id: expect.stringMatching(/^rec_[0-9a-f]{16}$/) as string,
        origin: { name: 'Casa', lat: 41.387, lon: 2.17 },
        destination: {
          name: 'Feina',
          type: TFrequentPlace.WORK,
          lat: 41.4,
          lon: 2.19,
        },
        timeMode: TimePreference.DEPART_AT,
        weekdays: [1, 3],
        minute: 510,
        timesSeen: 4,
        confidence: 1,
      },
    ]);
  });

  it('finds nothing in a trip made only a few days', () => {
    expect(findPatterns([], NOW)).toEqual([]);
    expect(findPatterns(commute().slice(0, 2), NOW)).toEqual([]);
  });

  it('counts each day once, however many times it was searched', () => {
    const day = Array.from({ length: 10 }, () => trip('2026-12-07T07:30:00Z'));
    expect(findPatterns(day, NOW)).toEqual([]);

    const [pattern] = findPatterns([...commute(), ...day], NOW);
    expect(pattern.timesSeen).toBe(4);
  });

  it('finds nothing if the weekdays do not repeat', () => {
    const week = ['07', '08', '09', '10', '11'].map((day) =>
      trip(`2026-12-${day}T07:30:00Z`),
    );
    expect(findPatterns(week.reverse(), NOW)).toEqual([]);
  });

  it('leaves out the weekdays seen only once', () => {
    const records = [trip('2026-12-11T07:30:00Z'), ...commute()];
    expect(findPatterns(records, NOW)[0].weekdays).toEqual([1, 3]);
  });

  it('forgets a habit the user has left', () => {
    const later = new Date('2027-01-18T07:00:00Z');
    expect(findPatterns(commute(), later)).toEqual([]);
  });

  it('does not count today as missed, as there is still time', () => {
    expect(findPatterns(commute(), NOW)[0].confidence).toBe(1);

    const tomorrow = new Date('2026-12-15T07:00:00Z');
    // Two of three Mondays and two of two Wednesdays
    expect(findPatterns(commute(), tomorrow)[0].confidence).toBe(0.8);
  });

  it('keeps apart two times of the day', () => {
    const evening = [
      trip('2026-12-09T17:00:00Z'),
      trip('2026-12-07T17:00:00Z'),
      trip('2026-12-02T17:00:00Z'),
      trip('2026-11-30T17:00:00Z'),
    ];
    const patterns = findPatterns([...commute(), ...evening], NOW);

    expect(patterns.map(({ minute }) => minute).sort((a, b) => a - b)).toEqual([
      510, 1080,
    ]);
    expect(new Set(patterns.map(({ id }) => id)).size).toBe(2);
  });

  it('takes a point close by as the same place, with its usual name', () => {
    const records = commute();
    records[0] = trip('2026-12-09T07:32:00Z', {
      originName: 'La teva ubicació',
      originLat: 41.3875,
    });
    const [pattern] = findPatterns(records, NOW);

    expect(pattern.timesSeen).toBe(4);
    expect(pattern.origin).toEqual({ name: 'Casa', lat: 41.3875, lon: 2.17 });
  });

  it('keeps apart different destinations and time modes', () => {
    const [a, b, c, d] = commute();
    const platja = { destinationName: 'Platja', destinationLat: 41.37 };
    const arrive = { timeMode: TimePreference.ARRIVE_BY };

    expect(
      findPatterns([{ ...a, ...platja }, b, { ...c, ...platja }, d], NOW),
    ).toEqual([]);
    expect(
      findPatterns([{ ...a, ...arrive }, b, { ...c, ...arrive }, d], NOW),
    ).toEqual([]);
  });

  it('keeps the id when the time moves a little', () => {
    const later = commute().map((record) => ({
      ...record,
      plannedAt: new Date(record.plannedAt.getTime() + 20 * 60_000),
    }));
    const [before] = findPatterns(commute(), NOW);
    const [after] = findPatterns(later, NOW);

    expect(after.minute).toBe(530);
    expect(after.id).toBe(before.id);
  });

  it('ignores the trips planned for the next days and the ones to nowhere', () => {
    const planned = commute().map((record) => ({
      ...record,
      plannedAt: new Date(record.plannedAt.getTime() + 21 * 86_400_000),
    }));
    expect(findPatterns(planned, NOW)).toEqual([]);

    const nowhere = { destinationLat: 41.387, destinationLon: 2.17 };
    expect(findPatterns(commute(nowhere), NOW)).toEqual([]);
  });
});
