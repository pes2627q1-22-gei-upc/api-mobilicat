// The "Will I get there on time?" estimate (US #29). Every number that can be
// tuned is here.

/** Spare seconds at the destination needed to be ON_TIME. */
export const SAFE_ARRIVAL_SECONDS = 5 * 60;

/** A transfer with fewer spare seconds is TIGHT. */
export const TIGHT_TRANSFER_SECONDS = 2 * 60;
