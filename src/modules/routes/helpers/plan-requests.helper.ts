import { TimePreference } from '../../../database/enums';
import type {
  OtpPlanPreferences,
  OtpPlanRequest,
  OtpStreetMode,
  OtpTransitMode,
} from '../../otp/interfaces/otp-plan.interface';
import type { RoutesQueryDto } from '../dto/routes-query.dto';
import { AllowedTransitMode } from '../enums/allowed-transit-mode.enum';
import { RoutingPreference } from '../enums/routing-preference.enum';
import { StretchMode } from '../enums/stretch-mode.enum';

/**
 * Itineraries asked of the walk / shared bike / public transport search. More
 * than `limit`, because we sort them again and drop some (see isAllowed).
 */
export const PLAN_CANDIDATES = 10;

/**
 * The same with a routing preference. OTP sorts by time and cuts the list
 * there, so a short one would lose the routes with fewer transfers or less
 * walking that arrive later. 50 is the OTP default.
 */
export const PREFERENCE_PLAN_CANDIDATES = 50;

/** Cost of a transfer with FEWEST_TRANSFERS: 10 min of riding (OTP: 0). */
export const FEWEST_TRANSFERS_COST = 600;

/**
 * Walk reluctance with LESS_WALKING, twice the OTP default (2). Higher values
 * bring routes with 3 or 4 transfers to save very little walking.
 */
export const LESS_WALKING_RELUCTANCE = 4;

/**
 * The OTP modes of each kind the user can allow. All together they are every
 * mode we can show (ROUTE_TYPE_BY_MODE), so leaving a kind out only removes
 * its own lines.
 */
export const OTP_TRANSIT_MODES: Readonly<
  Record<AllowedTransitMode, readonly OtpTransitMode[]>
> = {
  [AllowedTransitMode.SUBWAY]: ['SUBWAY'],
  [AllowedTransitMode.BUS]: ['BUS', 'COACH', 'TROLLEYBUS'],
  [AllowedTransitMode.RAIL]: ['RAIL', 'MONORAIL'],
  [AllowedTransitMode.TRAM]: ['TRAM', 'CABLE_CAR'],
  [AllowedTransitMode.FUNICULAR]: ['FUNICULAR', 'GONDOLA'],
  [AllowedTransitMode.FERRY]: ['FERRY'],
};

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
 *
 * The preferences (routingPreference, transitModes, wheelchair) only go in
 * the first one: the others are a single street stretch in the user's own
 * vehicle, with no transfers, no walking and no public transport.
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

  const main = {
    ...base,
    preferences: planPreferences(query),
    first:
      query.routingPreference === RoutingPreference.FASTEST
        ? PLAN_CANDIDATES
        : PREFERENCE_PLAN_CANDIDATES,
  };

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
        ...main,
        modes: {
          ...(direct.length > 0 ? { direct } : { transitOnly: true }),
          transit: {
            access: accessEgress,
            egress: accessEgress,
            transfer: ['WALK'],
            transit: query.transitModes
              ?.flatMap((mode) => OTP_TRANSIT_MODES[mode])
              .map((mode) => ({ mode })),
          },
        },
      },
    });
  } else if (direct.length > 0) {
    searches.push({
      request: { ...main, modes: { directOnly: true, direct } },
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

/** What OTP has to prefer, or undefined to keep its defaults. */
function planPreferences(
  query: RoutesQueryDto,
): OtpPlanPreferences | undefined {
  const preferences: OtpPlanPreferences = {};
  if (query.routingPreference === RoutingPreference.FEWEST_TRANSFERS) {
    preferences.transit = { transfer: { cost: FEWEST_TRANSFERS_COST } };
  }
  if (query.routingPreference === RoutingPreference.LESS_WALKING) {
    preferences.street = { walk: { reluctance: LESS_WALKING_RELUCTANCE } };
  }
  if (query.wheelchair) {
    preferences.accessibility = { wheelchair: { enabled: true } };
  }
  return Object.keys(preferences).length > 0 ? preferences : undefined;
}
