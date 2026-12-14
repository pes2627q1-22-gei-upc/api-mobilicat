/**
 * Spare time to reach the stop before the vehicle leaves: the walk is an
 * estimate, and live times can move a little.
 */
export const SAFETY_MARGIN_SECONDS = 60;

export const DEFAULT_DEPARTURES = 3;
export const MAX_DEPARTURES = 5;

/** Routes asked of the planner: several can start with the same vehicle. */
export const CANDIDATE_ROUTES = 10;
