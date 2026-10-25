const DAY_MS = 24 * 60 * 60 * 1000;

/** `YYYYMMDD` (GTFS format) of the calendar date of `date` in `timeZone`. */
export function gtfsDateOf(date: Date, timeZone: string): string {
  // The en-CA locale writes dates as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(date)
    .replaceAll('-', '');
}

/** The GTFS date before `gtfsDate` (`20261101` → `20261031`). */
export function previousGtfsDate(gtfsDate: string): string {
  const [year, month, day] = splitGtfsDate(gtfsDate);
  const previous = new Date(Date.UTC(year, month - 1, day) - DAY_MS);
  return previous.toISOString().slice(0, 10).replaceAll('-', '');
}

/** Day of the week of a GTFS date: 0 = Monday … 6 = Sunday. */
export function weekdayOf(gtfsDate: string): number {
  const [year, month, day] = splitGtfsDate(gtfsDate);
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
}

/**
 * Start of a service day in ms since the epoch: "noon minus 12 h" in
 * `timeZone`, as GTFS defines it. The times of stop_times.txt are seconds
 * after this instant, and can go past 24 h (25:10:00).
 */
export function serviceDayStart(gtfsDate: string, timeZone: string): number {
  const [year, month, day] = splitGtfsDate(gtfsDate);
  const noonAsUtc = Date.UTC(year, month - 1, day, 12);
  return noonAsUtc - offsetMs(new Date(noonAsUtc), timeZone) - DAY_MS / 2;
}

/** Offset of `timeZone` from UTC at `date`, in ms (+2 h in summer in Spain). */
function offsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((item) => item.type === type)?.value);
  const wallTimeAsUtc = Date.UTC(
    part('year'),
    part('month') - 1,
    part('day'),
    part('hour'),
    part('minute'),
    part('second'),
  );
  return wallTimeAsUtc - Math.floor(date.getTime() / 1000) * 1000;
}

function splitGtfsDate(gtfsDate: string): [number, number, number] {
  return [
    Number(gtfsDate.slice(0, 4)),
    Number(gtfsDate.slice(4, 6)),
    Number(gtfsDate.slice(6, 8)),
  ];
}
