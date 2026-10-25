import { transit_realtime } from 'gtfs-realtime-bindings';
import type { MatchedCall } from './tmb-matcher';

/**
 * Builds a GTFS-RT feed of TripUpdates (the format OTP reads) with one
 * entity per dated trip and its predicted arrivals, in stop order.
 */
export function buildTripUpdatesFeed(
  calls: MatchedCall[],
  generatedAt: Date,
): transit_realtime.FeedMessage {
  const byTrip = new Map<string, MatchedCall[]>();
  for (const call of calls) {
    const key = `${call.tripId}|${call.serviceDate}`;
    const tripCalls = byTrip.get(key) ?? [];
    tripCalls.push(call);
    byTrip.set(key, tripCalls);
  }

  const toSeconds = (date: Date): number => Math.floor(date.getTime() / 1000);
  const entity: transit_realtime.IFeedEntity[] = [];
  for (const [key, tripCalls] of byTrip) {
    const { tripId, serviceDate } = tripCalls[0];
    tripCalls.sort((a, b) => a.stopSequence - b.stopSequence);
    // OTP rejects a trip whose times go backwards along its stops, so a
    // prediction earlier than the one at the previous stop is dropped
    const inOrder: MatchedCall[] = [];
    for (const call of tripCalls) {
      const previous = inOrder.at(-1);
      if (!previous || call.arrival >= previous.arrival) {
        inOrder.push(call);
      }
    }
    entity.push({
      id: key,
      tripUpdate: {
        trip: {
          tripId,
          startDate: serviceDate,
          scheduleRelationship:
            transit_realtime.TripDescriptor.ScheduleRelationship.SCHEDULED,
        },
        // TMB only predicts arrivals: the train is taken to leave when it
        // arrives, or OTP would keep the scheduled departure, which can be
        // later than the predicted arrival at the next stop
        stopTimeUpdate: inOrder.map((call) => ({
          stopSequence: call.stopSequence,
          stopId: call.stopId,
          arrival: { time: toSeconds(call.arrival) },
          departure: { time: toSeconds(call.arrival) },
        })),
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
