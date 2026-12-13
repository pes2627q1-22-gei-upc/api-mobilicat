import { roundPositions, simplifyLine } from './simplify-line.helper';

describe('simplifyLine', () => {
  it('keeps a line of two positions or fewer as it is', () => {
    expect(simplifyLine([])).toEqual([]);
    expect(
      simplifyLine([
        [2.1, 41.3],
        [2.2, 41.4],
      ]),
    ).toEqual([
      [2.1, 41.3],
      [2.2, 41.4],
    ]);
  });

  it('drops the positions that are on a straight line', () => {
    expect(
      simplifyLine([
        [2.1, 41.3],
        [2.15, 41.35],
        [2.2, 41.4],
      ]),
    ).toEqual([
      [2.1, 41.3],
      [2.2, 41.4],
    ]);
  });

  it('drops the positions closer to the line than the tolerance', () => {
    expect(
      simplifyLine([
        [2.1, 41.3],
        [2.15, 41.30001],
        [2.2, 41.3],
      ]),
    ).toEqual([
      [2.1, 41.3],
      [2.2, 41.3],
    ]);
  });

  it('keeps the corners', () => {
    const corner: [number, number][] = [
      [2.1, 41.3],
      [2.15, 41.3],
      [2.2, 41.3],
      [2.2, 41.35],
      [2.2, 41.4],
    ];

    expect(simplifyLine(corner)).toEqual([
      [2.1, 41.3],
      [2.2, 41.3],
      [2.2, 41.4],
    ]);
  });

  it('keeps every position farther than the tolerance', () => {
    const zigzag: [number, number][] = [
      [2.1, 41.3],
      [2.11, 41.31],
      [2.12, 41.3],
      [2.13, 41.31],
      [2.14, 41.3],
    ];

    expect(simplifyLine(zigzag)).toEqual(zigzag);
  });

  it('keeps the first and last position of a closed line', () => {
    const loop: [number, number][] = [
      [2.1, 41.3],
      [2.2, 41.3],
      [2.2, 41.4],
      [2.1, 41.3],
    ];

    const simplified = simplifyLine(loop);

    expect(simplified[0]).toEqual([2.1, 41.3]);
    expect(simplified[simplified.length - 1]).toEqual([2.1, 41.3]);
    expect(simplified).toContainEqual([2.2, 41.4]);
  });
});

describe('roundPositions', () => {
  it('rounds to 6 decimals', () => {
    expect(roundPositions([[2.123456789, 41.987654321]])).toEqual([
      [2.123457, 41.987654],
    ]);
  });

  it('joins positions that are equal once rounded', () => {
    expect(
      roundPositions([
        [2.1000001, 41.3],
        [2.1000002, 41.3],
        [2.2, 41.4],
      ]),
    ).toEqual([
      [2.1, 41.3],
      [2.2, 41.4],
    ]);
  });
});
