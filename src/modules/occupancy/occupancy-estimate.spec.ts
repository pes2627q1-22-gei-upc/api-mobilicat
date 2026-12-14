import { TOccupancyLevel } from '../../database/enums';
import { OccupancySource } from './enums/occupancy-source.enum';
import { estimateOccupancy } from './occupancy-estimate';
import { OCCUPANCY_WINDOW_MS } from './occupancy.constants';

const NOW = new Date('2026-12-13T09:00:00Z');
const { EMPTY, MODERATE, FULL } = TOccupancyLevel;

const minutesAgo = (minutes: number) =>
  new Date(NOW.getTime() - minutes * 60_000);

const report = (
  userId: string | null,
  level: TOccupancyLevel,
  minutes: number,
) => ({ userId, level, reportedAt: minutesAgo(minutes) });

describe('estimateOccupancy', () => {
  it('is null without reports', () => {
    expect(estimateOccupancy([], NOW)).toBeNull();
  });

  it('is null when every report is out of the window', () => {
    const old = new Date(NOW.getTime() - OCCUPANCY_WINDOW_MS);
    expect(
      estimateOccupancy([{ userId: 'a', level: FULL, reportedAt: old }], NOW),
    ).toBeNull();
  });

  it('gives the level of the only report', () => {
    expect(estimateOccupancy([report('a', FULL, 14)], NOW)).toEqual({
      level: FULL,
      source: OccupancySource.USERS,
      reportCount: 1,
      updatedAt: minutesAgo(14),
    });
  });

  it('takes the mean level and the time of the latest report', () => {
    const estimate = estimateOccupancy(
      [report('a', EMPTY, 3), report('b', FULL, 2), report('c', EMPTY, 3)],
      NOW,
    );
    expect(estimate).toEqual({
      level: MODERATE,
      source: OccupancySource.USERS,
      reportCount: 3,
      updatedAt: minutesAgo(2),
    });
  });

  it('gives more weight to the newer reports', () => {
    // Evenly weighted it would be MODERATE
    const estimate = estimateOccupancy(
      [report('a', EMPTY, 13), report('b', FULL, 0)],
      NOW,
    );
    expect(estimate?.level).toBe(FULL);
  });

  it('takes the fuller level halfway between two', () => {
    const halfway = (a: TOccupancyLevel, b: TOccupancyLevel) =>
      estimateOccupancy([report('a', a, 0), report('b', b, 0)], NOW)?.level;
    expect(halfway(EMPTY, MODERATE)).toBe(MODERATE);
    expect(halfway(MODERATE, FULL)).toBe(FULL);
  });

  it('counts only the latest report of each user', () => {
    const estimate = estimateOccupancy(
      [report('a', FULL, 12), report('a', FULL, 6), report('a', EMPTY, 0)],
      NOW,
    );
    expect(estimate).toMatchObject({ level: EMPTY, reportCount: 1 });
  });

  it('counts each report of purged accounts', () => {
    const estimate = estimateOccupancy(
      [report(null, FULL, 1), report(null, FULL, 2)],
      NOW,
    );
    expect(estimate?.reportCount).toBe(2);
  });
});
