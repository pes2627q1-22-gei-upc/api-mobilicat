import { Injectable, Logger } from '@nestjs/common';
import {
  type LocalTime,
  toLocalTime,
} from '../../common/helpers/local-time.helper';
import type { TripRecord } from '../../database/entities/user/trip-record.entity';
import { TimePreference, TTripKind } from '../../database/enums';
import { Weekday, WEEKDAYS } from '../favourite-routes/enums/weekday.enum';
import type { RouteResponseDto } from '../routes/dto/route-response.dto';
import { RoutesQueryDto } from '../routes/dto/routes-query.dto';
import type { TransitStretchResponseDto } from '../routes/dto/stretch-response.dto';
import { StretchMode } from '../routes/enums/stretch-mode.enum';
import { RoutesService } from '../routes/routes.service';
import { TripHistoryService } from '../trip-history/trip-history.service';
import type {
  RecommendationDto,
  RecommendationsResponseDto,
  RecommendationSuggestionDto,
} from './dto/recommendations-response.dto';
import {
  findPatterns,
  metersBetween,
  type TripPattern,
} from './helpers/trip-patterns.helper';
import {
  JUST_STARTED_MS,
  MAX_RECOMMENDATIONS,
  MAX_RECORDS,
  RECOMMENDATIONS_TIME_ZONE,
  SAME_PLACE_METERS,
  SHOW_AFTER_DEPARTURE_MIN,
  SHOW_BEFORE_ARRIVAL_MIN,
  SHOW_BEFORE_DEPARTURE_MIN,
} from './recommendations.constants';

const MINUTE_MS = 60_000;

/** What the user may want to do now, from the trips they repeat (US #30). */
@Injectable()
export class RecommendationsService {
  private readonly logger = new Logger(RecommendationsService.name);

  constructor(
    private readonly tripHistory: TripHistoryService,
    private readonly routes: RoutesService,
  ) {}

  async find(userId: string): Promise<RecommendationsResponseDto> {
    if (!(await this.tripHistory.isAllowed(userId))) {
      return { recommendations: [] };
    }
    const now = new Date();
    const local = toLocalTime(now, RECOMMENDATIONS_TIME_ZONE);
    const records = await this.tripHistory.findAll(userId, MAX_RECORDS);

    const distance = ({ minute }: TripPattern) =>
      Math.abs(minute - local.minute);
    const patterns = findPatterns(records, now)
      .filter((pattern) => isTimeFor(pattern, local))
      .filter((pattern) => !isJustStarted(pattern, records, now))
      .sort((a, b) => distance(a) - distance(b) || b.confidence - a.confidence);
    // The same trip can be there by its departure and by its arrival
    const unique = patterns.filter(
      ({ id }, index) => patterns.findIndex((p) => p.id === id) === index,
    );
    return {
      recommendations: await Promise.all(
        unique
          .slice(0, MAX_RECOMMENDATIONS)
          .map((pattern) => this.recommend(pattern, local, now)),
      ),
    };
  }

  private async recommend(
    pattern: TripPattern,
    local: LocalTime,
    now: Date,
  ): Promise<RecommendationDto> {
    const { id, origin, destination, timeMode, timesSeen, confidence } =
      pattern;
    const days = new Set(pattern.weekdays.map(toWeekday));
    return {
      id,
      origin,
      destination,
      pattern: {
        weekdays: WEEKDAYS.filter((day) => days.has(day)),
        time: toClock(pattern.minute),
        timeMode,
        timesSeen,
        confidence,
      },
      suggestion: await this.suggest(pattern, local, now),
    };
  }

  /** Null if there is no route, or the planner does not answer. */
  private async suggest(
    { origin, destination, timeMode, minute }: TripPattern,
    local: LocalTime,
    now: Date,
  ): Promise<RecommendationSuggestionDto | null> {
    const usual = now.getTime() + (minute - local.minute) * MINUTE_MS;
    const query = new RoutesQueryDto();
    query.from = { lat: origin.lat, lon: origin.lon };
    query.to = { lat: destination.lat, lon: destination.lon };
    query.timePreference = timeMode;
    query.time = new Date(
      timeMode === TimePreference.DEPART_AT
        ? Math.max(usual, now.getTime())
        : usual,
    ).toISOString();
    try {
      const { routes } = await this.routes.plan(query);
      const route = routes.find(
        ({ startTime }) => Date.parse(startTime) >= now.getTime() - MINUTE_MS,
      );
      return route ? toSuggestion(route) : null;
    } catch (error) {
      this.logger.warn(`Recommendation without a route: ${String(error)}`);
      return null;
    }
  }
}

function isTimeFor(
  { weekdays, minute, timeMode }: TripPattern,
  local: LocalTime,
): boolean {
  if (!weekdays.includes(local.weekday)) return false;
  const left = minute - local.minute;
  return timeMode === TimePreference.ARRIVE_BY
    ? left >= 0 && left <= SHOW_BEFORE_ARRIVAL_MIN
    : left >= -SHOW_AFTER_DEPARTURE_MIN && left <= SHOW_BEFORE_DEPARTURE_MIN;
}

/** The user is already on the way, or has just arrived. */
function isJustStarted(
  { destination }: TripPattern,
  records: readonly TripRecord[],
  now: Date,
): boolean {
  return records.some(
    ({ kind, createdAt, destinationLat, destinationLon }) =>
      kind === TTripKind.STARTED &&
      now.getTime() - createdAt.getTime() < JUST_STARTED_MS &&
      metersBetween(destination, {
        lat: destinationLat,
        lon: destinationLon,
      }) <= SAME_PLACE_METERS,
  );
}

function toSuggestion(route: RouteResponseDto): RecommendationSuggestionDto {
  const ride = route.stretches.find(
    (stretch): stretch is TransitStretchResponseDto =>
      stretch.mode === StretchMode.PUBLIC_TRANSPORT,
  );
  return {
    leaveAt: route.startTime,
    vehicleDeparture: ride?.startTime ?? null,
    line: ride
      ? {
          shortName: ride.lineShortName ?? ride.lineLongName,
          color: ride.color,
          textColor: ride.textColor,
        }
      : null,
    stopName: ride?.from.name ?? null,
  };
}

/** WEEKDAYS starts on Monday; in LocalTime 0 is Sunday. */
const toWeekday = (weekday: number): Weekday => WEEKDAYS[(weekday + 6) % 7];

const toClock = (minute: number): string =>
  [Math.floor(minute / 60), minute % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
