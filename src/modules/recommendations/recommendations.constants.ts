export const RECOMMENDATIONS_TIME_ZONE = 'Europe/Madrid';

// What counts as a habit. Initial values, kept here so they are easy to change

/** Two points at most this far apart are the same place. */
export const SAME_PLACE_METERS = 250;
/** The trips of a habit are all within this time of the day. */
export const TIME_WINDOW_MIN = 60;
/** Different days the trip has to be seen. */
export const MIN_DAYS = 3;
/** Times each weekday has to be seen to be part of the habit. */
export const MIN_TIMES_PER_WEEKDAY = 2;
/** Share of the weeks the trip is made, since it was first seen. */
export const MIN_CONFIDENCE = 0.5;
/** The usual time is rounded to this many minutes. */
export const TIME_ROUNDING_MIN = 5;
/** Only the newest trips are read. */
export const MAX_RECORDS = 500;

// When a habit is recommended, in minutes from now to its usual time

/** It appears this long before leaving… */
export const SHOW_BEFORE_DEPARTURE_MIN = 60;
/** …and stays a while, as the user may be late. */
export const SHOW_AFTER_DEPARTURE_MIN = 30;
/** With an arrival time, there has to be time for the trip too. */
export const SHOW_BEFORE_ARRIVAL_MIN = 120;

/** A trip started this recently is not recommended again. */
export const JUST_STARTED_MS = 3 * 60 * 60 * 1000;
export const MAX_RECOMMENDATIONS = 3;
