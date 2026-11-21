import { TStretchMode } from '../../database/enums';
import { FavouriteRoute } from '../../database/entities/user/favourite-route.entity';
import { WEEKDAYS, Weekday } from './enums/weekday.enum';

export const ROUTE_TIME_ZONE = 'Europe/Madrid';

const timeFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: ROUTE_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

export function toLocalTime(epochMs: number): string {
  return timeFormat.format(new Date(epochMs));
}

export function secondsBetween(startMs: number, endMs: number): number {
  return Math.round((endMs - startMs) / 1000);
}

export function weekdayColumns(
  weekdays: Weekday[],
): Pick<FavouriteRoute, Weekday> {
  const days = new Set(weekdays);
  return Object.fromEntries(
    WEEKDAYS.map((day) => [day, days.has(day)]),
  ) as Pick<FavouriteRoute, Weekday>;
}

export function weekdaysOf(
  favourite: Pick<FavouriteRoute, Weekday>,
): Weekday[] {
  return WEEKDAYS.filter((day) => favourite[day]);
}

export function isPublicTransport(mode: TStretchMode): boolean {
  return mode === TStretchMode.PUBLIC_TRANSPORT;
}
