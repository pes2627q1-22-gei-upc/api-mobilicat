import { ON_TIME_SECONDS } from '../delays/delays.constants';

/** A forgotten route stops being followed this long after its arrival. */
export const GRACE_MS = 60 * 60 * 1000;

/** The arrival of a route that starts now can be at most this far. */
export const MAX_DURATION_MS = 24 * 60 * 60 * 1000;

export const MAX_STRETCHES = 20;
export const MAX_INTERMEDIATE_STOPS = 200;

/**
 * A stretch still counts this long after its end: an operator can stop
 * sending the delay of a trip that has not arrived yet.
 */
export const STRETCH_MARGIN_MS = 5 * 60 * 1000;

/** How often the active routes are checked. */
export const CHECK_INTERVAL_MS = 60 * 1000;

/** Less than this is on time, like in the punctuality of the lines. */
export const MIN_DELAY_SECONDS = ON_TIME_SECONDS.max;
