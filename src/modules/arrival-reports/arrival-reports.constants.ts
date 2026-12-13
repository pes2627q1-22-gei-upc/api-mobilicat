const MINUTE = 60 * 1000;

/**
 * OTP feeds whose realtime comes from arrival reports. Only feeds without
 * official realtime: OTP clears a feed's realtime on every full update, so
 * two updaters on one feed would erase each other.
 */
export const COMMUNITY_FEED_IDS: readonly string[] = ['generalitat'];

/** Calls asked to OTP: from this long ago... */
export const CANDIDATES_BEFORE_MS = 60 * MINUTE;
/** ...to this long ahead. */
export const CANDIDATES_AFTER_MS = 20 * MINUTE;
/** Most calls OTP returns per pattern in that window. */
export const MAX_CALLS_PER_PATTERN = 30;

/** A report can be this much before the expected arrival... */
export const MAX_EARLY_MS = 5 * MINUTE;
/** ...or this much after it. */
export const MAX_LATE_MS = 60 * MINUTE;

/**
 * A report this soon after another one at the same stop is about the same
 * vehicle: it confirms that call instead of marking the next one.
 */
export const SAME_BUS_WINDOW_MS = 3 * MINUTE;

/**
 * Calls whose distance to the report is within this of the nearest one's
 * are a tie: the first of them is taken.
 */
export const TIE_WINDOW_MS = 2 * MINUTE;

/** A trip leaves the feed when its last report is older than this. */
export const FEED_MAX_AGE_MS = 45 * MINUTE;
/** How often the feed is rebuilt from the reports. */
export const FEED_REFRESH_MS = 30 * 1000;
/** A feed not rebuilt for this long is served empty. */
export const FEED_STALE_AFTER_MS = 2 * MINUTE;

/** Reports per user in RATE_LIMIT_WINDOW_MS. */
export const RATE_LIMIT_MAX = 10;
export const RATE_LIMIT_WINDOW_MS = 10 * MINUTE;
