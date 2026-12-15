import {
  type ArrivalCandidatesQueryResult,
  type OtpArrivalStoptime,
  toCandidates,
} from './arrival-candidates';

// 2026-12-13 00:00 in Europe/Madrid
const SERVICE_DAY = Date.parse('2026-12-12T23:00:00Z') / 1000;
const EIGHT = 8 * 3600;

function stoptime(
  tripId: string,
  overrides: Partial<OtpArrivalStoptime> = {},
): OtpArrivalStoptime {
  return {
    serviceDay: SERVICE_DAY,
    scheduledArrival: EIGHT,
    scheduledDeparture: EIGHT,
    realtimeArrival: EIGHT,
    realtime: false,
    realtimeState: 'SCHEDULED',
    stopPosition: 7,
    headsign: null,
    trip: {
      gtfsId: `generalitat:${tripId}`,
      directionId: '1',
      tripHeadsign: 'Igualada',
    },
    ...overrides,
  };
}

function result(
  patterns: { route: string; stoptimes: OtpArrivalStoptime[] }[],
): ArrivalCandidatesQueryResult {
  return {
    stop: {
      stoptimesForPatterns: patterns.map(({ route, stoptimes }) => ({
        pattern: { route: { gtfsId: route } },
        stoptimes,
      })),
    },
  };
}

describe('toCandidates', () => {
  it('maps the calls of the line', () => {
    const candidates = toCandidates(
      result([
        {
          route: 'generalitat:R1',
          stoptimes: [
            stoptime('T1', {
              scheduledDeparture: EIGHT + 300,
              realtime: true,
              realtimeArrival: EIGHT + 240,
            }),
          ],
        },
        { route: 'generalitat:R2', stoptimes: [stoptime('T2')] },
      ]),
      'generalitat:R1',
      undefined,
      'Europe/Madrid',
    );
    expect(candidates).toEqual([
      {
        tripSourceId: 'T1',
        serviceDate: '2026-12-13',
        stopSequence: 7,
        headsign: 'Igualada',
        scheduledArrival: new Date('2026-12-13T07:00:00Z'),
        scheduledDeparture: new Date('2026-12-13T07:05:00Z'),
        expectedArrival: new Date('2026-12-13T07:04:00Z'),
      },
    ]);
  });

  it('says where it goes by its last stop when the feed has no headsign', () => {
    const candidates = toCandidates(
      {
        stop: {
          stoptimesForPatterns: [
            {
              pattern: {
                route: { gtfsId: 'generalitat:R1' },
                stops: [{ name: 'Barcelona' }, { name: 'Igualada' }],
              },
              stoptimes: [
                stoptime('T1', {
                  trip: {
                    gtfsId: 'generalitat:T1',
                    directionId: '1',
                    tripHeadsign: null,
                  },
                }),
              ],
            },
          ],
        },
      },
      'generalitat:R1',
      undefined,
      'Europe/Madrid',
    );
    expect(candidates[0].headsign).toBe('Igualada');
  });

  it('filters by direction and drops cancelled calls', () => {
    const candidates = toCandidates(
      result([
        {
          route: 'generalitat:R1',
          stoptimes: [
            stoptime('OUT', {
              trip: {
                gtfsId: 'generalitat:OUT',
                directionId: '0',
                tripHeadsign: null,
              },
            }),
            stoptime('IN'),
            stoptime('CANCELLED', { realtimeState: 'CANCELED' }),
          ],
        },
      ]),
      'generalitat:R1',
      true,
      'Europe/Madrid',
    );
    expect(candidates.map((call) => call.tripSourceId)).toEqual(['IN']);
  });

  it('does not filter when the direction is null', () => {
    const candidates = toCandidates(
      result([
        {
          route: 'generalitat:R1',
          stoptimes: [
            stoptime('OUT', {
              trip: {
                gtfsId: 'generalitat:OUT',
                directionId: '0',
                tripHeadsign: null,
              },
            }),
            stoptime('IN'),
          ],
        },
      ]),
      'generalitat:R1',
      null,
      'Europe/Madrid',
    );
    expect(candidates.map((call) => call.tripSourceId)).toEqual(['OUT', 'IN']);
  });

  it('keeps the calls without a direction when filtering', () => {
    const candidates = toCandidates(
      result([
        {
          route: 'generalitat:R1',
          stoptimes: [
            stoptime('A', {
              trip: {
                gtfsId: 'generalitat:A',
                directionId: null,
                tripHeadsign: null,
              },
            }),
            stoptime('B'),
          ],
        },
      ]),
      'generalitat:R1',
      false,
      'Europe/Madrid',
    );
    expect(candidates.map((call) => call.tripSourceId)).toEqual(['A']);
    expect(
      toCandidates(
        { stop: null },
        'generalitat:R1',
        undefined,
        'Europe/Madrid',
      ),
    ).toEqual([]);
  });
});
