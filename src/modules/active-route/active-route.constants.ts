/** A forgotten route stops being followed this long after its arrival. */
export const GRACE_MS = 60 * 60 * 1000;

/** The arrival of a route that starts now can be at most this far. */
export const MAX_DURATION_MS = 24 * 60 * 60 * 1000;

export const MAX_STRETCHES = 20;
export const MAX_INTERMEDIATE_STOPS = 200;
