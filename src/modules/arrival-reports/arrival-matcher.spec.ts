import {
  type CandidateCall,
  matchCall,
  type PriorReport,
} from './arrival-matcher';

const NOW = new Date('2026-12-13T08:00:00Z');
const MIN = 60 * 1000;

/** A call expected `minutes` from NOW (negative: in the past). */
function call(
  tripSourceId: string,
  minutes: number,
  scheduledMinutes = minutes,
): CandidateCall {
  return {
    tripSourceId,
    serviceDate: '2026-12-13',
    stopSequence: 5,
    headsign: 'Igualada',
    scheduledArrival: new Date(NOW.getTime() + scheduledMinutes * MIN),
    scheduledDeparture: new Date(NOW.getTime() + scheduledMinutes * MIN),
    expectedArrival: new Date(NOW.getTime() + minutes * MIN),
  };
}

/** A report of `tripSourceId` at the stop `minutesAgo` before NOW. */
function report(tripSourceId: string, minutesAgo: number): PriorReport {
  return {
    tripSourceId,
    serviceDate: '2026-12-13',
    stopSequence: 5,
    observedAt: new Date(NOW.getTime() - minutesAgo * MIN),
  };
}

describe('matchCall', () => {
  it('takes the call expected nearest to now', () => {
    const match = matchCall(
      [call('A', -20), call('B', -4), call('C', 25)],
      [],
      NOW,
    );
    expect(match).toEqual({
      call: expect.objectContaining({ tripSourceId: 'B' }),
      confirmsPrevious: false,
      isAmbiguous: false,
    });
  });

  it('uses the expected (realtime) arrival, not the scheduled one', () => {
    // A was scheduled 20 min ago but runs 19 min late
    const match = matchCall([call('A', -1, -20), call('B', -8)], [], NOW);
    expect(match?.call.tripSourceId).toBe('A');
  });

  describe('same bus', () => {
    it('confirms the call reported in the last 3 min', () => {
      // Someone reported A 1 min ago; B is now nearer, but it is the same bus
      const match = matchCall(
        [call('A', -1), call('B', 0)],
        [report('A', 1)],
        NOW,
      );
      expect(match).toEqual({
        call: expect.objectContaining({ tripSourceId: 'A' }),
        confirmsPrevious: true,
        isAmbiguous: false,
      });
    });

    it('two people reporting one bus do not mark the next one', () => {
      const candidates = [call('A', 0), call('B', 1)];
      const first = matchCall(candidates, [], NOW);
      expect(first?.call.tripSourceId).toBe('A');

      const later = new Date(NOW.getTime() + 2 * MIN);
      const second = matchCall(candidates, [report('A', 0)], later);
      expect(second?.call.tripSourceId).toBe('A');
      expect(second?.confirmsPrevious).toBe(true);
    });

    it('takes the most recently reported call', () => {
      const match = matchCall(
        [call('A', -2), call('B', 0)],
        [report('A', 2.5), report('B', 0.5)],
        NOW,
      );
      expect(match?.call.tripSourceId).toBe('B');
    });
  });

  describe('passed buses', () => {
    it('skips a call reported more than 3 min ago', () => {
      const match = matchCall(
        [call('A', -1), call('B', 4)],
        [report('A', 5)],
        NOW,
      );
      expect(match?.call.tripSourceId).toBe('B');
    });

    it('does not count an unreported bus as passed', () => {
      // A could be very late: without a report it is still a candidate
      const match = matchCall([call('A', -30), call('B', 30)], [], NOW);
      expect(match?.call.tripSourceId).toBe('A');
    });
  });

  describe('bounds', () => {
    it('accepts up to 5 min early and 60 min late', () => {
      expect(matchCall([call('A', 5)], [], NOW)?.call.tripSourceId).toBe('A');
      expect(matchCall([call('A', -60)], [], NOW)?.call.tripSourceId).toBe('A');
    });

    it('returns null outside them', () => {
      expect(matchCall([call('A', 5.5), call('B', -61)], [], NOW)).toBeNull();
    });

    it('returns null without candidates', () => {
      expect(matchCall([], [], NOW)).toBeNull();
    });

    it('returns null when every candidate has passed', () => {
      expect(matchCall([call('A', -1)], [report('A', 4)], NOW)).toBeNull();
    });
  });

  describe('ties', () => {
    it('takes the first expected of the calls within 2 min', () => {
      // B is nearest (1 min), A is 2.5 min away: within 1 + 2 min
      const match = matchCall([call('B', 1), call('A', -2.5)], [], NOW);
      expect(match).toEqual({
        call: expect.objectContaining({ tripSourceId: 'A' }),
        confirmsPrevious: false,
        isAmbiguous: true,
      });
    });

    it('is not a tie beyond 2 min', () => {
      const match = matchCall([call('A', -3.5), call('B', 1)], [], NOW);
      expect(match?.call.tripSourceId).toBe('B');
      expect(match?.isAmbiguous).toBe(false);
    });

    it('takes the next one when realtime says the first has left', () => {
      const match = matchCall(
        [call('A', -1), call('B', 0.5)],
        [report('A', 4)],
        NOW,
      );
      expect(match?.call.tripSourceId).toBe('B');
      expect(match?.isAmbiguous).toBe(false);
    });
  });
});
