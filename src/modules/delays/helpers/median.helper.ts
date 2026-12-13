/** Median of a list that is not empty, rounded. */
export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length / 2;
  return Math.round(
    (sorted[Math.ceil(middle) - 1] + sorted[Math.floor(middle)]) / 2,
  );
}
