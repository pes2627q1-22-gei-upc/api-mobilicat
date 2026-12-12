import { AlertEffect } from './enums/alert-effect.enum';

// The reliability index (US #34) starts at 100 and loses points for each
// factor. Every number that can be tuned is here.

/** Lowest score of the HIGH and MEDIUM levels. */
export const HIGH_SCORE = 80;
export const MEDIUM_SCORE = 50;

/** A departure is on time from 2 minutes early to 5 minutes late. */
export const ON_TIME_SECONDS = { min: -2 * 60, max: 5 * 60 };
/** Lost when the line with the worst record is never on time. */
export const PUNCTUALITY_PENALTY = 40;

export const PENALTY_PER_TRANSFER = 5;
export const MAX_TRANSFERS_PENALTY = 15;

/** Spare seconds at a transfer, and what is lost with fewer. */
export const MARGIN_PENALTIES = [
  { below: 2 * 60, penalty: 20 },
  { below: 5 * 60, penalty: 10 },
];
/** Missing a metro matters less: the next one comes soon. */
export const SUBWAY_MARGIN_WEIGHT = 0.5;
export const MAX_MARGIN_PENALTY = 30;

/** Alerts that do not make the trip any slower. */
export const HARMLESS_EFFECTS: readonly AlertEffect[] = [
  AlertEffect.ACCESSIBILITY_ISSUE,
  AlertEffect.ADDITIONAL_SERVICE,
  AlertEffect.NO_EFFECT,
];
/** Alerts with a serious effect on the trip. */
export const SERIOUS_EFFECTS: readonly AlertEffect[] = [
  AlertEffect.NO_SERVICE,
  AlertEffect.REDUCED_SERVICE,
  AlertEffect.SIGNIFICANT_DELAYS,
];
export const SERIOUS_ALERT_PENALTY = 20;
export const ALERT_PENALTY = 10;
/** Alerts where the operator does not say what the effect is. */
export const VAGUE_EFFECTS: readonly AlertEffect[] = [
  AlertEffect.OTHER_EFFECT,
  AlertEffect.UNKNOWN_EFFECT,
];
export const VAGUE_ALERT_PENALTY = 5;
/** An incident that is official or confirmed by an administrator. */
export const CONFIRMED_INCIDENT_PENALTY = 15;
export const UNCONFIRMED_INCIDENT_PENALTY = 5;
export const MAX_INCIDENTS_PENALTY = 40;
