import { TimePreference } from '../../../database/enums';
import type {
  OtpPlanRequest,
  OtpStreetMode,
} from '../../otp/interfaces/otp-plan.interface';
import type { RoutesQueryDto } from '../dto/routes-query.dto';
import { StretchMode } from '../enums/stretch-mode.enum';

/**
 * Itineraries asked of the walk / shared bike / public transport search. More
 * than `limit`, because we sort them again and drop some (see isAllowed).
 */
export const PLAN_CANDIDATES = 10;

/** One search to run, and the mode of its single stretch if door to door. */
export interface PlanSearch {
  request: OtpPlanRequest;
  /** Set for the CAR and BIKE searches: their routes are one stretch. */
  directMode?: StretchMode.CAR | StretchMode.BIKE;
}

/**
 * The searches for a query: one for walking, shared bikes and public
 * transport together, and one more for each door to door mode (CAR, BIKE),
 * never combined with public transport. They all start from the same time.
 */
export function buildPlanSearches(
  query: RoutesQueryDto,
  now: Date,
): PlanSearch[] {
  const modes = new Set(query.modes);
  const time = query.time ? new Date(query.time) : now;
  const at = time.toISOString();
  const dateTime =
    query.timePreference === TimePreference.ARRIVE_BY
      ? { latestArrival: at }
      : { earliestDeparture: at };
  const base = { origin: query.from, destination: query.to, dateTime };

  const searches: PlanSearch[] = [];

  // Walking is always allowed to reach a stop or a docking station. A walk
  // only route is dropped later unless WALK was asked for.
  // OTP needs BICYCLE_RENTAL together with WALK in the same leg.
  const bikeShare: OtpStreetMode[] = modes.has(StretchMode.BIKE_SHARE)
    ? ['BICYCLE_RENTAL']
    : [];
  const direct: OtpStreetMode[] =
    modes.has(StretchMode.WALK) || bikeShare.length > 0
      ? ['WALK', ...bikeShare]
      : [];

  if (modes.has(StretchMode.PUBLIC_TRANSPORT)) {
    const accessEgress: OtpStreetMode[] = ['WALK', ...bikeShare];
    searches.push({
      request: {
        ...base,
        first: PLAN_CANDIDATES,
        modes: {
          ...(direct.length > 0 ? { direct } : { transitOnly: true }),
          transit: {
            access: accessEgress,
            egress: accessEgress,
            transfer: ['WALK'],
          },
        },
      },
    });
  } else if (direct.length > 0) {
    searches.push({
      request: {
        ...base,
        first: PLAN_CANDIDATES,
        modes: { directOnly: true, direct },
      },
    });
  }

  const doorToDoor = [
    [StretchMode.CAR, 'CAR'],
    [StretchMode.BIKE, 'BICYCLE'],
  ] as const;
  for (const [mode, otpMode] of doorToDoor) {
    if (!modes.has(mode)) continue;
    searches.push({
      directMode: mode,
      request: {
        ...base,
        first: 1,
        modes: { directOnly: true, direct: [otpMode] },
      },
    });
  }
  return searches;
}
