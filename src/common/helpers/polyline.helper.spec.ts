import { decodePolyline } from './polyline.helper';

describe('decodePolyline', () => {
  it('decodes the example of the format documentation as [lon, lat]', () => {
    expect(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([
      [-120.2, 38.5],
      [-120.95, 40.7],
      [-126.453, 43.252],
    ]);
  });

  it('returns no positions for an empty string', () => {
    expect(decodePolyline('')).toEqual([]);
  });

  it('stops at the last whole point of a truncated string', () => {
    expect(decodePolyline('_p~iF~ps|U_ulL')).toEqual([[-120.2, 38.5]]);
  });
});
