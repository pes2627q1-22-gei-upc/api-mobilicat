type Position = [number, number];

export const SIMPLIFY_TOLERANCE_DEGREES = 0.00005;
export const COORDINATE_DECIMALS = 6;

function distanceToSegment(
  [x, y]: Position,
  [x1, y1]: Position,
  [x2, y2]: Position,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(x - x1, y - y1);
  const t = Math.max(
    0,
    Math.min(1, ((x - x1) * dx + (y - y1) * dy) / lengthSquared),
  );
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
}

export function simplifyLine(
  positions: Position[],
  tolerance = SIMPLIFY_TOLERANCE_DEGREES,
): Position[] {
  if (positions.length <= 2) return [...positions];

  const keep = Array.from({ length: positions.length }, () => false);
  keep[0] = true;
  keep[positions.length - 1] = true;
  const stack: [number, number][] = [[0, positions.length - 1]];

  for (let range = stack.pop(); range; range = stack.pop()) {
    const [first, last] = range;
    let farthest = -1;
    let maxDistance = tolerance;
    for (let i = first + 1; i < last; i++) {
      const distance = distanceToSegment(
        positions[i],
        positions[first],
        positions[last],
      );
      if (distance > maxDistance) {
        maxDistance = distance;
        farthest = i;
      }
    }
    if (farthest !== -1) {
      keep[farthest] = true;
      stack.push([first, farthest], [farthest, last]);
    }
  }

  return positions.filter((_, i) => keep[i]);
}

export function roundPositions(
  positions: Position[],
  decimals = COORDINATE_DECIMALS,
): Position[] {
  const factor = 10 ** decimals;
  const rounded: Position[] = [];
  for (const [lon, lat] of positions) {
    const position: Position = [
      Math.round(lon * factor) / factor,
      Math.round(lat * factor) / factor,
    ];
    const previous = rounded[rounded.length - 1];
    if (
      !previous ||
      previous[0] !== position[0] ||
      previous[1] !== position[1]
    ) {
      rounded.push(position);
    }
  }
  return rounded;
}
