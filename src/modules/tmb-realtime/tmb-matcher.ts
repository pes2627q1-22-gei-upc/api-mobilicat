import {
  gtfsDateOf,
  previousGtfsDate,
  serviceDayStart,
} from './helpers/service-day.helper';
import type { TmbPrediction } from './interfaces/tmb-prediction.interface';
import type { ScheduledCall, TmbSchedule } from './tmb-schedule';

/** A prediction farther than this from every scheduled call is dropped. */
export const MAX_MATCH_DISTANCE_MS = 15 * 60 * 1000;

/** A prediction tied to the scheduled call it belongs to. */
export interface MatchedCall {
  tripId: string;
  /** GTFS date (`YYYYMMDD`) of the service day the trip runs on. */
  serviceDate: string;
  stopId: string;
  stopSequence: number;
  arrival: Date;
}

/** A candidate trip for a group of predictions, and how well it fits. */
interface Fit {
  calls: ScheduledCall[];
  date: string;
  /** Mean distance between predicted and scheduled times, in ms. */
  distance: number;
}

/** Lower case, without accents or spaces, to compare destinations. */
function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase();
}

/**
 * Groups the predictions of the same vehicle: a metro train has a service
 * code (`vehicleId`) at every station it is about to reach. Predictions
 * without one (buses) stay alone.
 */
function groupByVehicle(predictions: TmbPrediction[]): TmbPrediction[][] {
  const groups = new Map<string, TmbPrediction[]>();
  const alone: TmbPrediction[][] = [];
  for (const prediction of predictions) {
    if (!prediction.vehicleId) {
      alone.push([prediction]);
      continue;
    }
    const key = `${prediction.line}|${prediction.destination}|${prediction.vehicleId}`;
    const group = groups.get(key) ?? [];
    group.push(prediction);
    groups.set(key, group);
  }
  return [...groups.values(), ...alone];
}

/**
 * Ties the predictions of TMB to trips of the timetable. TMB says "train 109
 * of the L1 to Fondo reaches station 137 at 08:03" but not which trip of
 * the timetable it is. For each train we take the trip towards the same
 * destination whose scheduled times at those stations are, on average, the
 * nearest. A trip is given to one train only.
 */
export function matchPredictions(
  predictions: TmbPrediction[],
  schedule: TmbSchedule,
  timeZone: string,
): MatchedCall[] {
  /** `${tripId}|${date}` of the trips already given to a train. */
  const usedTrips = new Set<string>();
  /** `${tripId}|${date}|${stopSequence}` of the calls already used. */
  const usedCalls = new Set<string>();
  /** `${tripId}|${date}` of the trips that already have a bus prediction. */
  const tripsWithBus = new Set<string>();
  const matched: MatchedCall[] = [];

  const earliest = (group: TmbPrediction[]): number =>
    Math.min(...group.map((prediction) => prediction.arrival.getTime()));
  const groups = groupByVehicle(predictions).sort(
    (a, b) => earliest(a) - earliest(b),
  );

  for (const group of groups) {
    const fit = bestFit(group, schedule, timeZone, usedTrips, usedCalls);
    if (!fit) {
      continue;
    }
    const tripKey = `${fit.calls[0].trip.tripId}|${fit.date}`;
    const isVehicle = group.length > 1 || !!group[0].vehicleId;
    if (isVehicle) {
      usedTrips.add(tripKey);
    }
    group.forEach((prediction, i) => {
      const call = fit.calls[i];
      usedCalls.add(`${tripKey}|${call.stopSequence}`);
      // A bus has no id, so its predictions at several stops are matched one
      // by one and can land on different buses of the same trip. Only the
      // earliest (the stop it is about to reach) is kept: OTP carries that
      // delay to the following stops, and the times cannot contradict each
      // other. Groups are in arrival order, so the first one is the earliest.
      if (!isVehicle) {
        if (tripsWithBus.has(tripKey)) {
          return;
        }
        tripsWithBus.add(tripKey);
      }
      matched.push({
        tripId: call.trip.tripId,
        serviceDate: fit.date,
        stopId: call.stopId,
        stopSequence: call.stopSequence,
        arrival: prediction.arrival,
      });
    });
  }
  return matched;
}

/**
 * The trip that best fits a group of predictions of one vehicle: it must
 * call at every station of the group, within MAX_MATCH_DISTANCE_MS of each
 * prediction. Null if no trip does.
 */
function bestFit(
  group: TmbPrediction[],
  schedule: TmbSchedule,
  timeZone: string,
  usedTrips: Set<string>,
  usedCalls: Set<string>,
): Fit | null {
  const [first] = group;
  // For each prediction, the calls of its line at its stop, by trip
  const callsByTrip = group.map(
    (prediction) =>
      new Map(
        schedule
          .callsAt(prediction.stopCode, prediction.line)
          .map((call) => [call.trip.tripId, call]),
      ),
  );

  // Trips towards the same destination; if no trip has it (the names differ
  // between the API and the timetable), trips in any direction
  const destination = normalize(first.destination);
  const atFirstStop = [...callsByTrip[0].values()];
  const sameDestination = atFirstStop.filter(
    (call) => normalize(call.trip.headsign) === destination,
  );
  const candidates = sameDestination.length > 0 ? sameDestination : atFirstStop;

  // A trip past midnight belongs to the previous service day (25:10:00)
  const today = gtfsDateOf(first.arrival, timeZone);
  let best: Fit | null = null;
  for (const date of [previousGtfsDate(today), today]) {
    const dayStart = serviceDayStart(date, timeZone);
    for (const candidate of candidates) {
      const { trip } = candidate;
      const tripKey = `${trip.tripId}|${date}`;
      if (usedTrips.has(tripKey) || !schedule.runsOn(trip.serviceId, date)) {
        continue;
      }

      const calls: ScheduledCall[] = [];
      let total = 0;
      for (let i = 0; i < group.length; i++) {
        const call = callsByTrip[i].get(trip.tripId);
        if (!call || usedCalls.has(`${tripKey}|${call.stopSequence}`)) {
          break;
        }
        const scheduled = dayStart + call.arrival * 1000;
        const distance = Math.abs(group[i].arrival.getTime() - scheduled);
        if (distance > MAX_MATCH_DISTANCE_MS) {
          break;
        }
        calls.push(call);
        total += distance;
      }

      const distance = total / group.length;
      if (
        calls.length === group.length &&
        distance < (best?.distance ?? Infinity)
      ) {
        best = { calls, date, distance };
      }
    }
  }
  return best;
}
