/** OTP feeds with realtime (stop-time-updater in router-config.json). */
export const REALTIME_FEEDS: readonly string[] = [
  'renfe',
  'fgc',
  'amb',
  'tmb',
  'tbx',
  'tbs',
];

/** The days and hours of the history are those of Catalonia. */
export const DELAYS_TIME_ZONE = 'Europe/Madrid';

/** Hours of each time band of the history. */
export const TIME_BAND_HOURS = 2;

/** Delays kept per line, stop, day of the week and time band. */
export const MAX_DELAYS_PER_SLOT = 30;

/** Departures needed to predict a delay. */
export const MIN_SAMPLE_SIZE = 10;

/** A bigger difference is a wrong match of the feed, not a delay. */
export const MAX_DELAY_SECONDS = 60 * 60;

/** How often the departures are checked. */
export const COLLECT_INTERVAL_MS = 2 * 60 * 1000;

/**
 * A call with no reports for this long gets no more: later ones are about the
 * next vehicle (see SAME_BUS_WINDOW_MS of the arrival reports).
 */
export const REPORTS_SETTLE_MS = 5 * 60 * 1000;

/** A departure is on time from 2 minutes early to 5 minutes late. */
export const ON_TIME_SECONDS = { min: -2 * 60, max: 5 * 60 };
