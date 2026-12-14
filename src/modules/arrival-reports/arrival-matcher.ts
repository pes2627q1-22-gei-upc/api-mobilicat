import {
  MAX_EARLY_MS,
  MAX_LATE_MS,
  SAME_BUS_WINDOW_MS,
  TIE_WINDOW_MS,
} from './arrival-reports.constants';

/** A call of the reported line at the reported stop, from OTP. */
export interface CandidateCall {
  tripSourceId: string;
  /** `YYYY-MM-DD`. */
  serviceDate: string;
  /** GTFS stop_sequence. */
  stopSequence: number;
  headsign: string | null;
  scheduledArrival: Date;
  /** Later than the arrival where the vehicle waits at the stop. */
  scheduledDeparture: Date;
  /** OTP's realtime arrival if it has one, else the scheduled one. */
  expectedArrival: Date;
}

/** An earlier report of the same line at the same stop. */
export interface PriorReport {
  tripSourceId: string;
  serviceDate: string;
  stopSequence: number;
  observedAt: Date;
}

export interface CallMatch {
  call: CandidateCall;
  /** The report is about a vehicle someone reported moments ago. */
  confirmsPrevious: boolean;
  /** Another call was as likely: see TIE_WINDOW_MS. */
  isAmbiguous: boolean;
}

export function callKey(call: {
  tripSourceId: string;
  serviceDate: string;
  stopSequence: number;
}): string {
  return `${call.tripSourceId}|${call.serviceDate}|${call.stopSequence}`;
}

/**
 * Ties "a vehicle of the line has just arrived at the stop" to one of the
 * line's calls there (plan/08-arrival-reports.md, "Matching"):
 *
 * 1. Same bus: a call reported in the last SAME_BUS_WINDOW_MS is the vehicle
 *    still at the stop, or just leaving: the report confirms it.
 * 2. Passed buses: a call reported before that has left the stop.
 * 3. Bounds: up to MAX_EARLY_MS before and MAX_LATE_MS after the expected
 *    arrival.
 * 4. Nearest: the call expected nearest to now.
 * 5. Tie: of the calls within TIE_WINDOW_MS of the nearest one's distance,
 *    the first one expected (vehicles of a line rarely overtake each other).
 *
 * Null if no call fits.
 */
export function matchCall(
  candidates: CandidateCall[],
  priorReports: PriorReport[],
  now: Date,
): CallMatch | null {
  const nowMs = now.getTime();
  const lastReportAt = new Map<string, number>();
  for (const report of priorReports) {
    const key = callKey(report);
    const at = report.observedAt.getTime();
    if (at > (lastReportAt.get(key) ?? -Infinity)) {
      lastReportAt.set(key, at);
    }
  }

  // 1. The most recently reported call, if it was reported moments ago
  let sameBus: CandidateCall | null = null;
  let sameBusAt = nowMs - SAME_BUS_WINDOW_MS;
  for (const call of candidates) {
    const at = lastReportAt.get(callKey(call));
    if (at !== undefined && at >= sameBusAt) {
      sameBus = call;
      sameBusAt = at;
    }
  }
  if (sameBus) {
    return { call: sameBus, confirmsPrevious: true, isAmbiguous: false };
  }

  // 2 and 3
  const distance = (call: CandidateCall): number =>
    Math.abs(call.expectedArrival.getTime() - nowMs);
  const open = candidates
    .filter((call) => !lastReportAt.has(callKey(call)))
    .filter((call) => {
      const ahead = call.expectedArrival.getTime() - nowMs;
      return ahead <= MAX_EARLY_MS && ahead >= -MAX_LATE_MS;
    })
    .sort((a, b) => a.expectedArrival.getTime() - b.expectedArrival.getTime());
  if (open.length === 0) {
    return null;
  }

  // 4 and 5
  const nearest = Math.min(...open.map(distance));
  const tied = open.filter((call) => distance(call) <= nearest + TIE_WINDOW_MS);
  return {
    call: tied[0],
    confirmsPrevious: false,
    isAmbiguous: tied.length > 1,
  };
}
