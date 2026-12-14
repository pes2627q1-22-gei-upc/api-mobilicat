import { createHash } from 'node:crypto';
import {
  type LocalTime,
  toLocalTime,
} from '../../../common/helpers/local-time.helper';
import type { TripRecord } from '../../../database/entities/user/trip-record.entity';
import { TFrequentPlace, type TimePreference } from '../../../database/enums';
import { DAY_MS } from '../../trip-history/trip-history.constants';
import {
  MIN_CONFIDENCE,
  MIN_DAYS,
  MIN_TIMES_PER_WEEKDAY,
  RECOMMENDATIONS_TIME_ZONE,
  SAME_PLACE_METERS,
  TIME_ROUNDING_MIN,
  TIME_WINDOW_MIN,
} from '../recommendations.constants';

const METERS_PER_DEGREE = 111_320;
const DAY_MIN = 24 * 60;
/** Where each part of the day starts: early, morning, midday, evening, night. */
const DAY_PARTS = [0, 5, 11, 16, 21].map((hour) => hour * 60);

export interface Place {
  name: string;
  lat: number;
  lon: number;
}

/** A trip the user makes often: same ends, weekdays and time of the day. */
export interface TripPattern {
  /** The same while the user keeps going there at that part of the day. */
  id: string;
  origin: Place;
  destination: Place & { type: TFrequentPlace };
  timeMode: TimePreference;
  /** 0 is Sunday, in order. */
  weekdays: number[];
  /** Usual time, in minutes since midnight. */
  minute: number;
  /** Different days it was seen. */
  timesSeen: number;
  /** From 0 to 1: how many of those weekdays the trip was made. */
  confidence: number;
}

export type PatternRecord = Pick<
  TripRecord,
  | 'originName'
  | 'originLat'
  | 'originLon'
  | 'destinationName'
  | 'destinationType'
  | 'destinationLat'
  | 'destinationLon'
  | 'timeMode'
  | 'plannedAt'
>;

type LocalRecord = PatternRecord & LocalTime;

/** Finds the trips repeated in `records`, which come with the newest first. */
export function findPatterns(
  records: readonly PatternRecord[],
  now: Date,
): TripPattern[] {
  const today = toLocalTime(now, RECOMMENDATIONS_TIME_ZONE);
  const past = records
    .map((record) => ({
      ...record,
      ...toLocalTime(record.plannedAt, RECOMMENDATIONS_TIME_ZONE),
    }))
    .filter(({ date }) => date <= today.date);

  return groupByEnds(past)
    .flatMap(groupByTime)
    .flatMap((group) => toPattern(group, today) ?? []);
}

/** Straight line, good enough for places in the same city. */
export function metersBetween(
  a: Pick<Place, 'lat' | 'lon'>,
  b: Pick<Place, 'lat' | 'lon'>,
): number {
  const north = (a.lat - b.lat) * METERS_PER_DEGREE;
  const east =
    (a.lon - b.lon) * METERS_PER_DEGREE * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(north, east);
}

const originOf = (record: PatternRecord): Place => ({
  name: record.originName,
  lat: record.originLat,
  lon: record.originLon,
});

const destinationOf = (record: PatternRecord): Place => ({
  name: record.destinationName,
  lat: record.destinationLat,
  lon: record.destinationLon,
});

/** Same origin, destination and time mode. The first of a group is its center. */
function groupByEnds(records: LocalRecord[]): LocalRecord[][] {
  const groups: LocalRecord[][] = [];
  const near = (a: Place, b: Place) => metersBetween(a, b) <= SAME_PLACE_METERS;
  for (const record of records) {
    const origin = originOf(record);
    const destination = destinationOf(record);
    if (near(origin, destination)) continue;
    const group = groups.find(
      ([center]) =>
        center.timeMode === record.timeMode &&
        near(originOf(center), origin) &&
        near(destinationOf(center), destination),
    );
    if (group) group.push(record);
    else groups.push([record]);
  }
  return groups;
}

/** Takes the time window with the most days, then the next one, and so on. */
function groupByTime(records: LocalRecord[]): LocalRecord[][] {
  const groups: LocalRecord[][] = [];
  let left = records;
  for (;;) {
    let best: LocalRecord[] = [];
    let bestDays = 0;
    for (const start of new Set(left.map(({ minute }) => minute))) {
      const group = left.filter(
        ({ minute }) => minute >= start && minute <= start + TIME_WINDOW_MIN,
      );
      const days = datesOf(group).size;
      if (days > bestDays) [best, bestDays] = [group, days];
    }
    if (bestDays < MIN_DAYS) return groups;
    groups.push(best);
    const taken = new Set(best);
    left = left.filter((record) => !taken.has(record));
  }
}

function toPattern(group: LocalRecord[], today: LocalTime): TripPattern | null {
  const weekdays: number[] = [];
  let seen = 0;
  let possible = 0;
  for (let weekday = 0; weekday < 7; weekday++) {
    const dates = datesOf(group.filter((record) => record.weekday === weekday));
    if (dates.size < MIN_TIMES_PER_WEEKDAY) continue;
    const [first] = [...dates].sort((a, b) => a.localeCompare(b));
    const weeks = weeksSince(first, dates, today);
    if (dates.size / weeks < MIN_CONFIDENCE) continue;
    weekdays.push(weekday);
    seen += dates.size;
    possible += weeks;
  }
  if (seen < MIN_DAYS) return null;

  const usual = group.filter(({ weekday }) => weekdays.includes(weekday));
  const [newest] = usual;
  const origin = {
    ...originOf(newest),
    name: mostCommon(usual.map(({ originName }) => originName)),
  };
  const destination = {
    ...destinationOf(newest),
    name: mostCommon(usual.map(({ destinationName }) => destinationName)),
    type: mostCommon(usual.map(({ destinationType }) => destinationType)),
  };
  const minute = usualMinute(usual);
  return {
    id: idOf(destination.name, minute),
    origin,
    destination,
    timeMode: newest.timeMode,
    weekdays,
    minute,
    timesSeen: seen,
    confidence: Math.round((seen / possible) * 100) / 100,
  };
}

const datesOf = (records: LocalRecord[]) =>
  new Set(records.map(({ date }) => date));

/**
 * How many times the weekday of `first` has come since then, both included.
 * Today only counts if the trip is already made: there is still time.
 */
function weeksSince(
  first: string,
  dates: ReadonlySet<string>,
  today: LocalTime,
): number {
  const days = Math.round(
    (Date.parse(today.date) - Date.parse(first)) / DAY_MS,
  );
  const pending = days % 7 === 0 && !dates.has(today.date) ? 1 : 0;
  return Math.floor(days / 7) + 1 - pending;
}

/** The median, so that one odd day does not move it. */
function usualMinute(records: LocalRecord[]): number {
  const minutes = records.map(({ minute }) => minute).sort((a, b) => a - b);
  const median = minutes[Math.floor(minutes.length / 2)];
  return (Math.round(median / TIME_ROUNDING_MIN) * TIME_ROUNDING_MIN) % DAY_MIN;
}

/** The first one if there is a tie: the newest. */
function mostCommon<T>(values: T[]): T {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  let [best] = values;
  for (const [value, count] of counts) {
    if (count > (counts.get(best) ?? 0)) best = value;
  }
  return best;
}

/**
 * Where the user goes and in which part of the day. Without the exact time,
 * the origin or the weekdays, which change a little from week to week: the app
 * remembers by this id what the user does not want to see again.
 */
function idOf(destinationName: string, minute: number): string {
  const part = DAY_PARTS.findLastIndex((start) => minute >= start);
  const key = `${destinationName.trim().toLowerCase()}|${part}`;
  return `rec_${createHash('sha256').update(key).digest('hex').slice(0, 16)}`;
}
