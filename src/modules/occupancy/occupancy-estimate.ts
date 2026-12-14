import type { OccupancyReport } from '../../database/entities/community/occupancy-report.entity';
import { TOccupancyLevel } from '../../database/enums';
import type { OccupancyEstimateDto } from './dto/occupancy-estimate.dto';
import { OccupancySource } from './enums/occupancy-source.enum';
import { OCCUPANCY_WINDOW_MS } from './occupancy.constants';

/** From the emptiest to the fullest: the mean is taken over the positions. */
const LEVELS = [
  TOccupancyLevel.EMPTY,
  TOccupancyLevel.MODERATE,
  TOccupancyLevel.FULL,
] as const;

/**
 * The occupancy that the reports of one trip or line add up to, or null
 * without reports in the last OCCUPANCY_WINDOW_MS.
 *
 * It is the mean level, where a report weighs less the older it is (nothing
 * at the end of the window). Halfway between two levels, the fuller one wins.
 * Only the latest report of each user counts, so nobody can outvote the rest
 * by repeating theirs.
 */
export function estimateOccupancy(
  reports: Pick<OccupancyReport, 'userId' | 'level' | 'reportedAt'>[],
  now: Date,
): OccupancyEstimateDto | null {
  const latestFirst = reports.toSorted(
    (a, b) => b.reportedAt.getTime() - a.reportedAt.getTime(),
  );
  const users = new Set<string>();
  let reportCount = 0;
  let totalWeight = 0;
  let total = 0;
  for (const { userId, level, reportedAt } of latestFirst) {
    const age = Math.max(now.getTime() - reportedAt.getTime(), 0);
    if (age >= OCCUPANCY_WINDOW_MS) {
      break;
    }
    // Reports of purged accounts have no user: each one counts
    if (userId !== null) {
      if (users.has(userId)) {
        continue;
      }
      users.add(userId);
    }
    const weight = 1 - age / OCCUPANCY_WINDOW_MS;
    reportCount += 1;
    totalWeight += weight;
    total += weight * LEVELS.indexOf(level);
  }
  if (reportCount === 0) {
    return null;
  }
  return {
    level: LEVELS[Math.round(total / totalWeight)],
    source: OccupancySource.USERS,
    reportCount,
    updatedAt: latestFirst[0].reportedAt,
  };
}
