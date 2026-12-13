import { transit_realtime } from 'gtfs-realtime-bindings';
import {
  buildCommunityFeed,
  expectedDeparture,
  type ReportedCall,
} from './arrival-reports-feed';

const NOW = new Date('2026-12-13T08:00:00Z');
const at = (iso: string): number => Date.parse(iso) / 1000;

function reported(overrides: Partial<ReportedCall>): ReportedCall {
  return {
    tripSourceId: 'T1',
    serviceDate: '2026-12-13',
    stopSequence: 3,
    stopSourceId: 'P3',
    scheduledAt: new Date('2026-12-13T07:50:00Z'),
    scheduledDepartureAt: new Date('2026-12-13T07:50:00Z'),
    observedAt: new Date('2026-12-13T07:54:00Z'),
    ...overrides,
  };
}

describe('buildCommunityFeed', () => {
  it('sends one update per trip, at its furthest reported stop', () => {
    const feed = buildCommunityFeed(
      [
        reported({}),
        reported({
          stopSequence: 5,
          stopSourceId: 'P5',
          scheduledAt: new Date('2026-12-13T07:56:00Z'),
          scheduledDepartureAt: new Date('2026-12-13T07:56:00Z'),
          observedAt: new Date('2026-12-13T07:59:00Z'),
        }),
        reported({ tripSourceId: 'T2' }),
      ],
      NOW,
    );
    const json = transit_realtime.FeedMessage.toObject(feed, {
      enums: String,
      longs: Number,
    });

    expect(json.header).toEqual({
      gtfsRealtimeVersion: '2.0',
      incrementality: 'FULL_DATASET',
      timestamp: at('2026-12-13T08:00:00Z'),
    });
    expect(json.entity).toHaveLength(2);
    expect(json.entity[0]).toEqual({
      id: 'T1|2026-12-13',
      tripUpdate: {
        trip: {
          tripId: 'T1',
          startDate: '20261213',
          scheduleRelationship: 'SCHEDULED',
        },
        stopTimeUpdate: [
          {
            stopSequence: 5,
            stopId: 'P5',
            arrival: { time: at('2026-12-13T07:59:00Z') },
            departure: { time: at('2026-12-13T07:59:00Z') },
          },
        ],
        timestamp: at('2026-12-13T08:00:00Z'),
      },
    });
  });

  it('sends the reported arrival and the expected departure', () => {
    // Scheduled 07:00 arrival and 07:05 departure, reported at 07:02
    const feed = buildCommunityFeed(
      [
        reported({
          scheduledAt: new Date('2026-12-13T07:00:00Z'),
          scheduledDepartureAt: new Date('2026-12-13T07:05:00Z'),
          observedAt: new Date('2026-12-13T07:02:00Z'),
        }),
      ],
      NOW,
    );
    const update = feed.entity[0].tripUpdate!.stopTimeUpdate![0];
    expect(Number(update.arrival!.time)).toBe(at('2026-12-13T07:02:00Z'));
    expect(Number(update.departure!.time)).toBe(at('2026-12-13T07:05:00Z'));
  });

  it('is an empty feed without reports', () => {
    expect(buildCommunityFeed([], NOW).entity).toEqual([]);
  });

  it('round-trips through protobuf', () => {
    const feed = buildCommunityFeed([reported({})], NOW);
    const decoded = transit_realtime.FeedMessage.decode(
      transit_realtime.FeedMessage.encode(feed).finish(),
    );
    expect(decoded.entity[0].tripUpdate?.trip.tripId).toBe('T1');
  });
});

describe('expectedDeparture', () => {
  // Scheduled to arrive at 17:00 and leave at 17:05
  const withWait = (observedAt: string): ReportedCall =>
    reported({
      scheduledAt: new Date('2026-12-13T16:00:00Z'),
      scheduledDepartureAt: new Date('2026-12-13T16:05:00Z'),
      observedAt: new Date(observedAt),
    });

  it.each([
    ['early, keeps its wait', '2026-12-13T15:57:00Z', '2026-12-13T16:02:00Z'],
    ['on time', '2026-12-13T16:00:00Z', '2026-12-13T16:05:00Z'],
    [
      'a little late, shortens its wait',
      '2026-12-13T16:02:00Z',
      '2026-12-13T16:05:00Z',
    ],
    [
      'after the scheduled departure',
      '2026-12-13T16:08:00Z',
      '2026-12-13T16:08:00Z',
    ],
  ])('%s', (_case, observedAt, departure) => {
    expect(expectedDeparture(withWait(observedAt))).toEqual(
      new Date(departure),
    );
  });

  it('leaves early from a stop without a scheduled wait', () => {
    // Scheduled 07:50, arrives 3 min early
    expect(
      expectedDeparture(
        reported({ observedAt: new Date('2026-12-13T07:47:00Z') }),
      ),
    ).toEqual(new Date('2026-12-13T07:47:00Z'));
  });
});
