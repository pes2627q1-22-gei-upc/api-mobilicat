import { encodePolyline } from '../../../common/helpers/polyline.testing';
import type { OtpPattern } from '../interfaces/otp-pattern.interface';
import { toLineGeometryFeature } from './line-geometry.helper';

function pattern(overrides: Partial<OtpPattern> = {}): OtpPattern {
  return {
    directionId: 0,
    headsign: 'Av. Tibidabo',
    trips: [{ gtfsId: 'tmb:t1' }],
    stops: [
      { gtfsId: 'tmb:A', lat: 41.38, lon: 2.18 },
      { gtfsId: 'tmb:B', lat: 41.39, lon: 2.17 },
      { gtfsId: 'tmb:C', lat: 41.4, lon: 2.15 },
    ],
    patternGeometry: {
      points: encodePolyline([
        [2.18, 41.38],
        [2.18, 41.39],
        [2.17, 41.39],
        [2.15, 41.4],
      ]),
    },
    ...overrides,
  };
}

describe('toLineGeometryFeature', () => {
  it('turns the path of the pattern into a GeoJSON LineString feature', () => {
    expect(toLineGeometryFeature(pattern())).toEqual({
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: [
          [2.18, 41.38],
          [2.18, 41.39],
          [2.17, 41.39],
          [2.15, 41.4],
        ],
      },
      properties: {
        directionId: false,
        tripHeadsign: 'Av. Tibidabo',
        approximate: false,
      },
    });
  });

  it('gives directionId true for direction 1 and null without one', () => {
    expect(
      toLineGeometryFeature(pattern({ directionId: 1 }))?.properties
        .directionId,
    ).toBe(true);
    expect(
      toLineGeometryFeature(pattern({ directionId: -1 }))?.properties
        .directionId,
    ).toBeNull();
  });

  it('joins the stops in order when there is no path', () => {
    const feature = toLineGeometryFeature(pattern({ patternGeometry: null }));

    expect(feature?.geometry.coordinates).toEqual([
      [2.18, 41.38],
      [2.17, 41.39],
      [2.15, 41.4],
    ]);
    expect(feature?.properties.approximate).toBe(true);
  });

  it('joins the stops when the path has fewer than two points', () => {
    const feature = toLineGeometryFeature(
      pattern({ patternGeometry: { points: encodePolyline([[2.18, 41.38]]) } }),
    );

    expect(feature?.properties.approximate).toBe(true);
    expect(feature?.geometry.coordinates).toHaveLength(3);
  });

  it('leaves out the stops without coordinates', () => {
    const feature = toLineGeometryFeature(
      pattern({
        patternGeometry: { points: null },
        stops: [
          { gtfsId: 'tmb:A', lat: 41.38, lon: 2.18 },
          { gtfsId: 'tmb:B', lat: null, lon: null },
          { gtfsId: 'tmb:C', lat: 41.4, lon: 2.15 },
        ],
      }),
    );

    expect(feature?.geometry.coordinates).toEqual([
      [2.18, 41.38],
      [2.15, 41.4],
    ]);
  });

  it('is null when neither the path nor the stops give a line', () => {
    expect(
      toLineGeometryFeature(
        pattern({
          patternGeometry: null,
          stops: [{ gtfsId: 'tmb:A', lat: 41.38, lon: 2.18 }],
        }),
      ),
    ).toBeNull();
  });

  it('simplifies the path and rounds it to 6 decimals', () => {
    const feature = toLineGeometryFeature(
      pattern({
        patternGeometry: {
          points: encodePolyline([
            [2.1, 41.3],
            [2.12, 41.300001],
            [2.14, 41.3],
            [2.16, 41.3],
          ]),
        },
      }),
    );

    expect(feature?.geometry.coordinates).toEqual([
      [2.1, 41.3],
      [2.16, 41.3],
    ]);
  });
});
