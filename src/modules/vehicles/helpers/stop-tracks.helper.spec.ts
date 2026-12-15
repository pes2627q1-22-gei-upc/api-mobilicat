import { encodePolyline } from '../../../common/helpers/polyline.testing';
import { toStopTracks, trackKey } from './stop-tracks.helper';

// The stops are by the track, not on it
const stops = [
  { gtfsId: 'tbx:1', lat: 41.0001, lon: 2 },
  { gtfsId: 'tbx:2', lat: 41.0101, lon: 2.01 },
  { gtfsId: 'tbx:3', lat: 41.0201, lon: 2.01 },
];

describe('toStopTracks', () => {
  it('cuts the path of the pattern at its stops', () => {
    const points = encodePolyline([
      [2, 41],
      [2.01, 41],
      [2.01, 41.01],
      [2.01, 41.02],
    ]);

    const tracks = toStopTracks([{ stops, patternGeometry: { points } }]);

    expect([...tracks]).toEqual([
      [
        trackKey('tbx:1', 'tbx:2'),
        [
          [2, 41],
          [2.01, 41],
          [2.01, 41.01],
        ],
      ],
      [
        trackKey('tbx:2', 'tbx:3'),
        [
          [2.01, 41.01],
          [2.01, 41.02],
        ],
      ],
    ]);
  });

  it('joins the stops with a straight line when there is no path', () => {
    const tracks = toStopTracks([{ stops, patternGeometry: null }]);

    expect(tracks.get(trackKey('tbx:1', 'tbx:2'))).toEqual([
      [2, 41.0001],
      [2.01, 41.0101],
    ]);
  });
});
