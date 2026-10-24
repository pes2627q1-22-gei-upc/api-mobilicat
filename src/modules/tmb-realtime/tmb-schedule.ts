import { strFromU8, unzipSync } from 'fflate';
import { forEachCsvRow } from './helpers/csv.helper';
import { weekdayOf } from './helpers/service-day.helper';

const WEEKDAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;

const GTFS_FILES = [
  'routes.txt',
  'trips.txt',
  'stops.txt',
  'stop_times.txt',
  'calendar.txt',
  'calendar_dates.txt',
];

//This file builds a schedule of TMB's trips and calls from the GTFS zip.

/** A trip of the TMB timetable. */
export interface ScheduledTrip {
  tripId: string;
  serviceId: string;
  /** route_short_name, e.g. `L1` or `V15`. */
  line: string;
  headsign: string;
}

/** A trip calling at a stop: one row of stop_times.txt. */
export interface ScheduledCall {
  trip: ScheduledTrip;
  stopId: string;
  stopSequence: number;
  /** Seconds after the start of the service day; can go past 24 h. */
  arrival: number;
}

interface CalendarRow {
  days: boolean[];
  startDate: string;
  endDate: string;
}

/** `H:MM:SS` → seconds; null if empty. */
function parseGtfsTime(time: string): number | null {
  if (!time) {
    return null;
  }
  const [hours, minutes, seconds] = time.split(':').map(Number);
  return hours * 3600 + minutes * 60 + seconds;
}

/**
 * The TMB timetable (static GTFS), indexed to answer "which trips of line X
 * call at stop Y". The realtime predictions of TMB name a stop by its code
 * and a line by its short name, so those are the keys.
 */
export class TmbSchedule {
  /** `${stopCode}|${line}` → the calls of that line at that stop. */
  //key of callsByStopAndLine is `${stopCode}|${line}`;
  //in callsByStopAndLine, we store the calls of that line at that stop,
  //which are the trips of that line that call at that stop.
  private readonly callsByStopAndLine = new Map<string, ScheduledCall[]>();
  private readonly calendar = new Map<string, CalendarRow>();
  /** `${serviceId}|${date}` → true (added) or false (removed). */
  private readonly exceptions = new Map<string, boolean>();

  /** Reads the GTFS zip of TMB. */
  static fromZip(zip: Uint8Array): TmbSchedule {
    const files = unzipSync(zip, {
      filter: (file) => GTFS_FILES.includes(file.name),
    });
    const read = (name: string): string =>
      files[name] ? strFromU8(files[name]) : '';
    return new TmbSchedule(read);
  }

  /** `read(name)` returns the text of a GTFS file ('' if it is missing). */
  constructor(read: (name: string) => string) {
    const lineOfRoute = new Map<string, string>();
    forEachCsvRow(read('routes.txt'), (get) => {
      lineOfRoute.set(get('route_id'), get('route_short_name'));
    });

    const trips = new Map<string, ScheduledTrip>();
    forEachCsvRow(read('trips.txt'), (get) => {
      trips.set(get('trip_id'), {
        tripId: get('trip_id'),
        serviceId: get('service_id'),
        line: lineOfRoute.get(get('route_id')) ?? '',
        headsign: get('trip_headsign'),
      });
    });

    const codeOfStop = new Map<string, string>();
    forEachCsvRow(read('stops.txt'), (get) => {
      codeOfStop.set(get('stop_id'), get('stop_code'));
    });

    forEachCsvRow(read('stop_times.txt'), (get) => {
      const trip = trips.get(get('trip_id'));
      const stopId = get('stop_id');
      const stopCode = codeOfStop.get(stopId);
      const arrival = parseGtfsTime(
        get('arrival_time') || get('departure_time'),
      );
      if (!trip || !stopCode || arrival === null) {
        return;
      }
      const key = `${stopCode}|${trip.line}`;
      let calls = this.callsByStopAndLine.get(key);
      if (!calls) {
        calls = [];
        this.callsByStopAndLine.set(key, calls);
      }
      calls.push({
        trip,
        stopId,
        stopSequence: Number(get('stop_sequence')),
        arrival,
      });
    });

    forEachCsvRow(read('calendar.txt'), (get) => {
      this.calendar.set(get('service_id'), {
        days: WEEKDAYS.map((day) => get(day) === '1'),
        startDate: get('start_date'),
        endDate: get('end_date'),
      });
    });
    forEachCsvRow(read('calendar_dates.txt'), (get) => {
      this.exceptions.set(
        `${get('service_id')}|${get('date')}`,
        get('exception_type') === '1',
      );
    });
  }

  /** Calls of `line` at the stop with code `stopCode`. */
  callsAt(stopCode: string, line: string): ScheduledCall[] {
    return this.callsByStopAndLine.get(`${stopCode}|${line}`) ?? [];
  }

  /** Whether a service runs on a GTFS date (`YYYYMMDD`). */
  runsOn(serviceId: string, gtfsDate: string): boolean {
    const exception = this.exceptions.get(`${serviceId}|${gtfsDate}`);
    if (exception !== undefined) {
      return exception;
    }
    const row = this.calendar.get(serviceId);
    return (
      !!row &&
      row.startDate <= gtfsDate &&
      gtfsDate <= row.endDate &&
      row.days[weekdayOf(gtfsDate)]
    );
  }
}
