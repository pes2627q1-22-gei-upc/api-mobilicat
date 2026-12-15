import { toServiceDate } from '../../common/helpers/service-time.helper';
import { headsignOf } from '../otp/otp-headsign.helper';
import { fromOtpId } from '../otp/otp-id.helper';
import type { CandidateCall } from './arrival-matcher';

// Like the departures board, but arrivals: a vehicle also arrives where
// nobody can board (the last stop), so non-pickups are kept
export const ARRIVAL_CANDIDATES_QUERY = `
  query ArrivalCandidates(
    $id: String!
    $startTime: Long!
    $timeRange: Int!
    $numberOfDepartures: Int!
  ) {
    stop(id: $id) {
      stoptimesForPatterns(
        startTime: $startTime
        timeRange: $timeRange
        numberOfDepartures: $numberOfDepartures
        omitNonPickups: false
      ) {
        pattern { route { gtfsId } stops { name } }
        stoptimes {
          serviceDay
          scheduledArrival
          scheduledDeparture
          realtimeArrival
          realtime
          realtimeState
          stopPosition
          headsign
          trip { gtfsId directionId tripHeadsign }
        }
      }
    }
  }
`;

export interface OtpArrivalStoptime {
  serviceDay: number;
  scheduledArrival: number;
  scheduledDeparture: number;
  realtimeArrival: number;
  realtime: boolean;
  realtimeState: 'SCHEDULED' | 'UPDATED' | 'CANCELED' | 'ADDED' | 'MODIFIED';
  /** GTFS stop_sequence. */
  stopPosition: number;
  headsign: string | null;
  trip: {
    gtfsId: string;
    directionId: string | null;
    tripHeadsign: string | null;
  };
}

export interface ArrivalCandidatesQueryResult {
  stop: {
    stoptimesForPatterns: {
      pattern: {
        route: { gtfsId: string };
        /** In order: the last one is where the pattern ends. */
        stops?: { name: string }[] | null;
      };
      stoptimes: OtpArrivalStoptime[];
    }[];
  } | null;
}

const NOON = 12 * 60 * 60;

/** An OTP time (service day + seconds) as a Date. */
function otpTime(serviceDay: number, seconds: number): Date {
  return new Date((serviceDay + seconds) * 1000);
}

/**
 * The calls of one line (`routeOtpId`, e.g. `generalitat:123`) in OTP's
 * answer, in the given direction if there is one (null or undefined: any
 * direction). Cancelled calls are left out: no vehicle arrives.
 */
export function toCandidates(
  result: ArrivalCandidatesQueryResult,
  routeOtpId: string,
  directionId: boolean | null | undefined,
  timeZone: string,
): CandidateCall[] {
  const candidates: CandidateCall[] = [];
  for (const { pattern, stoptimes } of result.stop?.stoptimesForPatterns ??
    []) {
    if (pattern.route.gtfsId !== routeOtpId) {
      continue;
    }
    for (const stoptime of stoptimes) {
      const tripSourceId = fromOtpId(stoptime.trip.gtfsId)?.sourceId;
      if (!tripSourceId || stoptime.realtimeState === 'CANCELED') {
        continue;
      }
      const direction = stoptime.trip.directionId;
      if (
        directionId != null &&
        direction != null &&
        (direction === '1') !== directionId
      ) {
        continue;
      }
      const { serviceDay } = stoptime;
      candidates.push({
        tripSourceId,
        // The service day starts at noon minus 12 h, which is not midnight
        // when the clocks change: noon always falls on the service date
        serviceDate: toServiceDate(otpTime(serviceDay, NOON), timeZone),
        stopSequence: stoptime.stopPosition,
        headsign: headsignOf(stoptime, pattern),
        scheduledArrival: otpTime(serviceDay, stoptime.scheduledArrival),
        scheduledDeparture: otpTime(
          serviceDay,
          Math.max(stoptime.scheduledDeparture, stoptime.scheduledArrival),
        ),
        expectedArrival: otpTime(
          serviceDay,
          stoptime.realtime
            ? stoptime.realtimeArrival
            : stoptime.scheduledArrival,
        ),
      });
    }
  }
  return candidates;
}
