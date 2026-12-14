import { KeyStopRole } from './key-stops.helper';

/** Minutes a fully crowded stop adds, per role, and the cap per route. */
export interface PenaltyWeights {
  transferMin: number;
  boardMin: number;
  alightMin: number;
  maxMin: number;
}

export const DEFAULT_PENALTY_WEIGHTS: PenaltyWeights = {
  transferMin: 6,
  boardMin: 4,
  alightMin: 2,
  maxMin: 10,
};

/** Below this factor (LOW) a stop adds nothing. */
export const PENALTY_FROM_FACTOR = 0.4;

/**
 * How much a crowd slows the user down, from 0 (factor 0.4 or less, LOW)
 * to 1 (factor 1.0), growing in a straight line.
 */
export function intensityOf(factor: number): number {
  const intensity = (factor - PENALTY_FROM_FACTOR) / (1 - PENALTY_FROM_FACTOR);
  return Math.min(1, Math.max(0, intensity));
}

function weightOf(role: KeyStopRole, weights: PenaltyWeights): number {
  switch (role) {
    case KeyStopRole.TRANSFER:
      return weights.transferMin;
    case KeyStopRole.BOARD:
      return weights.boardMin;
    case KeyStopRole.ALIGHT:
      return weights.alightMin;
  }
}

/** Minutes one stop adds: its intensity times the weight of its role. */
export function stopPenaltyMin(
  role: KeyStopRole,
  factor: number,
  weights: PenaltyWeights = DEFAULT_PENALTY_WEIGHTS,
): number {
  return intensityOf(factor) * weightOf(role, weights);
}

/**
 * Minutes a route is penalized, only to sort it: the sum over its key stops
 * with congestion data, at most `maxMin`.
 */
export function routePenaltyMin(
  stops: readonly { role: KeyStopRole; factor: number }[],
  weights: PenaltyWeights = DEFAULT_PENALTY_WEIGHTS,
): number {
  const total = stops.reduce(
    (sum, { role, factor }) => sum + stopPenaltyMin(role, factor, weights),
    0,
  );
  return Math.min(weights.maxMin, total);
}

/** Rounds to 1 decimal, for the response. */
export const roundPenalty = (minutes: number): number =>
  Math.round(minutes * 10) / 10;
