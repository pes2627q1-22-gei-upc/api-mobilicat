const MINUTE = 60 * 1000;

/** Only the reports of this long ago or less count in the estimate. */
export const OCCUPANCY_WINDOW_MS = 15 * MINUTE;

/** Least time between two reports of a user about the same trip or line. */
export const MIN_REPORT_INTERVAL_MS = 5 * MINUTE;

export const MAX_JOURNEY_ID_LENGTH = 512;
export const MAX_VEHICLE_ID_LENGTH = 255;
