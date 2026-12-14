/** Image types a profile picture can have. */
export const AVATAR_CONTENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type AvatarContentType = (typeof AVATAR_CONTENT_TYPES)[number];

/**
 * Largest profile picture, in bytes. The app sends 512 px JPEGs, which are
 * far smaller.
 */
export const AVATAR_MAX_BYTES = 1024 * 1024;

/** Reputation earned with each "useful" vote on an incident of the user. */
export const POINTS_PER_USEFUL_VOTE = 2;

/** Reputation lost (negative) with each "not useful" vote. */
export const POINTS_PER_NOT_USEFUL_VOTE = -1;

/**
 * People who must report the same vehicle at the same stop to validate their
 * arrival reports. It does not depend on ARRIVAL_REPORTS_MIN_REPORTS, which
 * says when a report is published.
 */
export const REPORTS_TO_VALIDATE_ARRIVAL = 2;

/** Reputation earned with each validated arrival report. */
export const POINTS_PER_VALIDATED_ARRIVAL = 1;

/**
 * Validated arrival reports of one service day that give points, so that two
 * friends cannot earn a lot by confirming each other.
 */
export const MAX_REWARDED_ARRIVALS_PER_DAY = 5;
