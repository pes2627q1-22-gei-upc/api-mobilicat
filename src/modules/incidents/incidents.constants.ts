const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

/** Longest description of an incident (after SanitizeText). */
export const INCIDENT_DESCRIPTION_MAX_LENGTH = 500;

/** How long an incident lasts when the user does not say when it ends. */
export const DEFAULT_INCIDENT_DURATION_MS = 2 * HOUR;

/** Longest an incident reported by a user can last. */
export const MAX_INCIDENT_DURATION_MS = 24 * HOUR;

/** How far in the past an incident can start: "it began a while ago". */
export const MAX_INCIDENT_START_PAST_MS = 1 * HOUR;

/** How far in the future an incident can start: a planned cut. */
export const MAX_INCIDENT_START_FUTURE_MS = 24 * HOUR;

/** Most incidents a list returns. */
export const MAX_INCIDENTS_PER_LIST = 100;

/** A date with a UTC offset (Z or ±hh:mm), so it is not read as local time. */
export const UTC_OFFSET_PATTERN = /(Z|[+-]\d{2}:?\d{2})$/;
