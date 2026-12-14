import { AffectationType } from '../enums/affectation-type.enum';
import type { RouteAffectation } from '../interfaces/active-route.interface';

/** A delay is notified again when it reaches each of these. */
const DELAY_STEPS_SECONDS = [0, 15 * 60, 30 * 60];

/**
 * What the user knows once told about an affectation. For a delay, every step
 * it has reached: it is not notified again if it gets shorter.
 */
export function keysOf(affectation: RouteAffectation): string[] {
  const { id, type, delaySeconds } = affectation;
  if (type !== AffectationType.DELAY) return [id];
  return DELAY_STEPS_SECONDS.filter((step) => (delaySeconds ?? 0) >= step).map(
    (step) => `${id}:${step}`,
  );
}

/** The affectations the user has not been told about, in the same order. */
export function newAffectations(
  affectations: RouteAffectation[],
  notifiedKeys: string[],
): RouteAffectation[] {
  return affectations.filter((affectation) =>
    keysOf(affectation).some((key) => !notifiedKeys.includes(key)),
  );
}
