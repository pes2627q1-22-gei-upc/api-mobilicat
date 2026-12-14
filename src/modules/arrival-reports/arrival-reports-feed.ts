import { transit_realtime } from 'gtfs-realtime-bindings';

/** The reports of one call, as the feed query groups them. */
export interface ReportedCall {
  tripSourceId: string;
  /** `YYYY-MM-DD`. */
  serviceDate: string;
  stopSequence: number;
  /** stop_id in the GTFS feed. */
  stopSourceId: string;
  scheduledAt: Date;
  scheduledDepartureAt: Date;
  /** Median of the reported arrivals. */
  observedAt: Date;
}

const toSeconds = (date: Date): number => Math.floor(date.getTime() / 1000);

/**
 * When the vehicle leaves, from when it arrived (a report is an arrival):
 * - early, it keeps its scheduled wait, so it also leaves early;
 * - late, it shortens the wait to leave at the scheduled departure;
 * - after the scheduled departure, it leaves as soon as it arrives.
 */
export function expectedDeparture(
  call: Pick<
    ReportedCall,
    'scheduledAt' | 'scheduledDepartureAt' | 'observedAt'
  >,
): Date {
  const observed = call.observedAt.getTime();
  const scheduledWait =
    call.scheduledDepartureAt.getTime() - call.scheduledAt.getTime();
  return new Date(
    Math.min(
      observed + scheduledWait,
      Math.max(observed, call.scheduledDepartureAt.getTime()),
    ),
  );
}

/**
 * GTFS-RT TripUpdates with one entity per dated trip, at the furthest stop
 * with reports: OTP carries that delay on to the next stops, and fills the
 * stops before it. Calls must already have enough reports.
 */
export function buildCommunityFeed(
  calls: ReportedCall[],
  generatedAt: Date,
): transit_realtime.FeedMessage {
  const latestByTrip = new Map<string, ReportedCall>();
  for (const call of calls) {
    const key = `${call.tripSourceId}|${call.serviceDate}`;
    const latest = latestByTrip.get(key);
    if (!latest || call.stopSequence > latest.stopSequence) {
      latestByTrip.set(key, call);
    }
  }

  const entity: transit_realtime.IFeedEntity[] = [];
  for (const [key, call] of latestByTrip) {
    const departure = expectedDeparture(call);
    entity.push({
      id: key,
      tripUpdate: {
        trip: {
          tripId: call.tripSourceId,
          startDate: call.serviceDate.replaceAll('-', ''),
          scheduleRelationship:
            transit_realtime.TripDescriptor.ScheduleRelationship.SCHEDULED,
        },
        stopTimeUpdate: [
          {
            stopSequence: call.stopSequence,
            stopId: call.stopSourceId,
            arrival: { time: toSeconds(call.observedAt) },
            departure: { time: toSeconds(departure) },
          },
        ],
        timestamp: toSeconds(generatedAt),
      },
    });
  }

  return transit_realtime.FeedMessage.create({
    header: {
      gtfsRealtimeVersion: '2.0',
      incrementality: transit_realtime.FeedHeader.Incrementality.FULL_DATASET,
      timestamp: toSeconds(generatedAt),
    },
    entity,
  });
}
