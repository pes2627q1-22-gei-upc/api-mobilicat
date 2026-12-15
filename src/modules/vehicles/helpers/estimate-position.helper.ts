import { VehicleStopStatus } from '../../realtime/enums/vehicle-stop-status.enum';

/** [longitude, latitude] */
export type Position = [number, number];

/** One stop of a trip, with its predicted times in seconds (null if unknown). */
export interface PredictedCall {
  stopId: string;
  arrival: number | null;
  departure: number | null;
}

export interface EstimatedPosition {
  position: Position;
  /** Degrees clockwise from north. */
  bearing: number | null;
  /** Stop the vehicle is at, or the next one. */
  stopId: string;
  status: VehicleStopStatus;
}

/** The path between two consecutive stops, from the first to the second. */
export type TrackBetween = (
  fromStopId: string,
  toStopId: string,
) => Position[] | undefined;

interface TimedCall {
  /** Position in the list of calls of the trip. */
  index: number;
  arrival: number;
  departure: number;
}

/** Longest stop in the middle of a trip, see departureFrom. */
const MAX_DWELL_S = 20;
/** Least time to leave for the ride to the next stop. */
const MIN_RIDE_S = 30;

/**
 * Where a vehicle is at `now`, from its predicted arrivals: on the path
 * between the last stop it got to and the next one, in proportion to the time
 * gone by. Null before the trip, after it, or if the path is not known.
 */
export function estimatePosition(
  calls: PredictedCall[],
  trackBetween: TrackBetween,
  now: number,
): EstimatedPosition | null {
  const timed = inOrder(calls);
  const nextIndex = timed.findIndex((call) => call.arrival > now);
  if (nextIndex <= 0) return null;

  const from = timed[nextIndex - 1];
  const to = timed[nextIndex];
  const path = pathBetween(calls, from.index, to.index, trackBetween);
  if (!path) return null;

  const departure = departureFrom(from, to);
  if (now <= departure) {
    return {
      ...pointAlong(path, 0),
      stopId: calls[from.index].stopId,
      status: VehicleStopStatus.STOPPED_AT,
    };
  }
  return {
    ...pointAlong(path, (now - departure) / (to.arrival - departure)),
    stopId: calls[to.index].stopId,
    status: VehicleStopStatus.IN_TRANSIT_TO,
  };
}

/**
 * The longest run of calls whose arrivals never go back in time. TRAM now and
 * then sends a wrong time for a stop, which must not move the vehicle there.
 */
function inOrder(calls: PredictedCall[]): TimedCall[] {
  let longest: TimedCall[] = [];
  const runs: TimedCall[][] = [];
  calls.forEach((call, index) => {
    const arrival = call.arrival ?? call.departure;
    if (arrival === null) return;

    let before: TimedCall[] = [];
    for (const run of runs) {
      if (run[run.length - 1].arrival <= arrival && run.length > before.length)
        before = run;
    }
    const run = [
      ...before,
      { index, arrival, departure: call.departure ?? arrival },
    ];
    runs.push(run);
    if (run.length > longest.length) longest = run;
  });
  return longest;
}

/**
 * When the vehicle leaves a stop. At the first one it waits for its departure.
 * At the others TRAM gives the timetable as the departure, which can be long
 * after the arrival, or even after the arrival at the next stop.
 */
function departureFrom(from: TimedCall, to: TimedCall): number {
  const departure =
    from.index === 0
      ? from.departure
      : Math.min(from.departure, from.arrival + MAX_DWELL_S);
  return Math.max(from.arrival, Math.min(departure, to.arrival - MIN_RIDE_S));
}

/** The path through every stop from one call to another. */
function pathBetween(
  calls: PredictedCall[],
  from: number,
  to: number,
  trackBetween: TrackBetween,
): Position[] | null {
  const path: Position[] = [];
  for (let i = from; i < to; i++) {
    const track = trackBetween(calls[i].stopId, calls[i + 1].stopId);
    if (!track) return null;
    path.push(...track);
  }
  return path.length > 0 ? path : null;
}

/** The point at a fraction (0 to 1) of the length of the path. */
function pointAlong(
  path: Position[],
  fraction: number,
): { position: Position; bearing: number | null } {
  const lengths = path.slice(1).map((end, i) => {
    const [dx, dy] = offset(path[i], end);
    return Math.hypot(dx, dy);
  });
  let left = fraction * lengths.reduce((sum, length) => sum + length, 0);

  for (let i = 0; i < lengths.length; i++) {
    // Repeated points have no direction
    if (lengths[i] === 0) continue;
    if (left <= lengths[i]) {
      const t = left / lengths[i];
      const [start, end] = [path[i], path[i + 1]];
      const [dx, dy] = offset(start, end);
      return {
        position: [
          start[0] + (end[0] - start[0]) * t,
          start[1] + (end[1] - start[1]) * t,
        ],
        bearing: ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360,
      };
    }
    left -= lengths[i];
  }
  return { position: path[path.length - 1], bearing: null };
}

/** East and north from one point to another, in degrees of latitude. */
function offset(from: Position, to: Position): [number, number] {
  const shrink = Math.cos((from[1] * Math.PI) / 180);
  return [(to[0] - from[0]) * shrink, to[1] - from[1]];
}
