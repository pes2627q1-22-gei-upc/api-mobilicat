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
