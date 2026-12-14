import {
  DEFAULT_PENALTY_WEIGHTS,
  intensityOf,
  roundPenalty,
  routePenaltyMin,
  stopPenaltyMin,
} from './congestion-penalty.helper';
import { KeyStopRole } from './key-stops.helper';

describe('congestion penalty', () => {
  it('gives no intensity to LOW stops (factor below 0.4)', () => {
    expect(intensityOf(0.1)).toBe(0);
    expect(intensityOf(0.39)).toBe(0);
    expect(intensityOf(0.4)).toBe(0);
  });

  it('grows the intensity in a straight line up to 1', () => {
    expect(intensityOf(0.7)).toBeCloseTo(0.5);
    expect(intensityOf(1)).toBe(1);
    expect(intensityOf(1.5)).toBe(1);
  });

  it('penalizes a LOW stop with 0 minutes, whatever its role', () => {
    for (const role of Object.values(KeyStopRole)) {
      expect(stopPenaltyMin(role, 0.3)).toBe(0);
    }
  });

  it('penalizes a transfer at 0.85 with 4.5 minutes', () => {
    expect(stopPenaltyMin(KeyStopRole.TRANSFER, 0.85)).toBeCloseTo(4.5);
  });

  it('weighs a fully crowded stop by its role (6, 4, 2)', () => {
    expect(stopPenaltyMin(KeyStopRole.TRANSFER, 1)).toBe(6);
    expect(stopPenaltyMin(KeyStopRole.BOARD, 1)).toBe(4);
    expect(stopPenaltyMin(KeyStopRole.ALIGHT, 1)).toBe(2);
  });

  it('adds the stops of a route', () => {
    expect(
      routePenaltyMin([
        { role: KeyStopRole.BOARD, factor: 0.7 },
        { role: KeyStopRole.ALIGHT, factor: 1 },
      ]),
    ).toBeCloseTo(2 + 2);
  });

  it('caps the route at 10 minutes', () => {
    expect(
      routePenaltyMin([
        { role: KeyStopRole.BOARD, factor: 1 },
        { role: KeyStopRole.TRANSFER, factor: 1 },
        { role: KeyStopRole.TRANSFER, factor: 1 },
        { role: KeyStopRole.ALIGHT, factor: 1 },
      ]),
    ).toBe(10);
  });

  it('uses the configured weights', () => {
    const weights = { ...DEFAULT_PENALTY_WEIGHTS, transferMin: 10, maxMin: 3 };
    expect(stopPenaltyMin(KeyStopRole.TRANSFER, 1, weights)).toBe(10);
    expect(
      routePenaltyMin([{ role: KeyStopRole.TRANSFER, factor: 1 }], weights),
    ).toBe(3);
  });

  it('is 0 for a route without data', () => {
    expect(routePenaltyMin([])).toBe(0);
  });

  it('rounds to 1 decimal', () => {
    expect(roundPenalty(4.4999)).toBe(4.5);
    expect(roundPenalty(0.04)).toBe(0);
  });
});
