import { VehicleStopStatus } from '../../realtime/enums/vehicle-stop-status.enum';
import {
  estimatePosition,
  type Position,
  type PredictedCall,
} from './estimate-position.helper';

// A line due north along a meridian: A, B, C and D, 0.01 degrees apart
const TRACKS: Record<string, Position[]> = {
  'A>B': [
    [2, 41],
    [2, 41.01],
  ],
  'B>C': [
    [2, 41.01],
    [2, 41.02],
  ],
  'C>D': [
    [2, 41.02],
    [2, 41.03],
  ],
};
const track = (from: string, to: string) => TRACKS[`${from}>${to}`];

function call(
  stopId: string,
  arrival: number | null,
  departure: number | null = arrival,
): PredictedCall {
  return { stopId, arrival, departure };
}

// Waits at A until 100, and gets to B at 200, C at 300 and D at 400
const trip = [
  call('A', 10, 100),
  call('B', 200),
  call('C', 300),
  call('D', 400),
];

describe('estimatePosition', () => {
  it('moves along the track in proportion to the time gone by', () => {
    const estimate = estimatePosition(trip, track, 225);

    expect(estimate).toEqual({
      position: [2, expect.closeTo(41.0125, 6)],
      bearing: 0,
      stopId: 'C',
      status: VehicleStopStatus.IN_TRANSIT_TO,
    });
  });

  it('waits at the first stop until the departure', () => {
    expect(estimatePosition(trip, track, 90)).toEqual(
      expect.objectContaining({
        position: [2, 41],
        stopId: 'A',
        status: VehicleStopStatus.STOPPED_AT,
      }),
    );
  });

  it('does not stay at a stop until a departure that is just the timetable', () => {
    const late = [call('A', 10), call('B', 200, 400), call('C', 300)];

    expect(estimatePosition(late, track, 210)?.status).toBe(
      VehicleStopStatus.STOPPED_AT,
    );
    expect(estimatePosition(late, track, 260)).toEqual(
      expect.objectContaining({
        position: [2, expect.closeTo(41.015, 6)],
        status: VehicleStopStatus.IN_TRANSIT_TO,
      }),
    );
  });

  it('is null before the trip and after it', () => {
    expect(estimatePosition(trip, track, 5)).toBeNull();
    expect(estimatePosition(trip, track, 401)).toBeNull();
    expect(estimatePosition([], track, 100)).toBeNull();
  });

  it('skips the stops with no time or with one that goes back', () => {
    const gaps = [
      call('A', 100),
      call('B', null),
      call('C', 50),
      call('D', 400),
    ];

    // Halfway from A to D, which is halfway from B to C
    expect(estimatePosition(gaps, track, 250)).toEqual(
      expect.objectContaining({
        position: [2, expect.closeTo(41.015, 6)],
        stopId: 'D',
      }),
    );
  });

  it('is null when the track is not known', () => {
    expect(estimatePosition(trip, () => undefined, 225)).toBeNull();
  });
});
