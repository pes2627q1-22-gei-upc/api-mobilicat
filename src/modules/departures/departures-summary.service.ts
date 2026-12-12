import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { encodeJourneyId } from '../../common/helpers/journey-id.helper';
import { toServiceDate } from '../../common/helpers/service-time.helper';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { fromOtpId, toOtpId } from '../otp/otp-id.helper';
import { OtpService } from '../otp/otp.service';
import { DeparturesSummaryQueryDto } from './dto/departures-summary-query.dto';
import { MAX_DEPARTURES_PER_LINE } from './dto/departures-summary-query.dto';
import type {
  DeparturesSummaryResponseDto,
  SummaryDepartureResponseDto,
  SummaryLineResponseDto,
  SummaryStopResponseDto,
} from './dto/departures-summary-response.dto';
import { SummaryStatus } from './enums/summary-status.enum';
import { NOON, otpTime } from './helpers/otp-time.helper';
import type { OtpPatternStoptimes } from './interfaces/otp-stoptime.interface';

/** OTP answers of less than this age are reused as they are. */
export const SUMMARY_CACHE_TTL_MS = 20_000;
/** Up to this age, an OTP answer is the timetable fallback when OTP is down. */
export const SUMMARY_FALLBACK_MAX_AGE_MS = 3 * 60 * 60 * 1000;
/** A slow OTP falls back to the timetable after this, instead of waiting. */
export const SUMMARY_OTP_TIMEOUT_MS = 3000;

const TIME_RANGE_SECONDS = 3 * 60 * 60;

// The most any request can use, plus one for a departure that leaves while
// the answer is cached
const DEPARTURES_PER_PATTERN = MAX_DEPARTURES_PER_LINE + 1;

const MINUTE_MS = 60 * 1000;

// The requested point, as a geography to compare with locations.geom
const POINT = 'ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography';

// All the stops in one query, so that 5 stops cost one round trip
const STOPS_DEPARTURES_QUERY = `
  query StopsDepartures(
    $ids: [String]
    $startTime: Long!
    $timeRange: Int!
    $numberOfDepartures: Int!
  ) {
    stops(ids: $ids) {
      gtfsId
      stoptimesForPatterns(
        startTime: $startTime
        timeRange: $timeRange
        numberOfDepartures: $numberOfDepartures
        omitNonPickups: true
      ) {
        pattern { route { gtfsId } }
        stoptimes {
          serviceDay
          scheduledArrival
          scheduledDeparture
          realtimeArrival
          realtimeDeparture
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

interface StopsDeparturesQueryResult {
  stops:
    | ({
        gtfsId: string;
        stoptimesForPatterns: OtpPatternStoptimes[] | null;
      } | null)[]
    | null;
}

/** An OTP answer for one stop. */
interface Snapshot {
  fetchedAt: number;
  patterns: OtpPatternStoptimes[];
}

/** The departures of a stop and whether they are fresh. */
interface Loaded extends Snapshot {
  fresh: boolean;
}

/** A requested stop with what is needed to ask OTP about it. */
interface StopToSummarize {
  stop: Stop;
  distance: number | null;
  /** Null when the agency is not in OTP. */
  otpStopId: string | null;
}

type LineRoute = Pick<
  Route,
  | 'routeId'
  | 'agencyId'
  | 'sourceId'
  | 'routeShortName'
  | 'routeLongName'
  | 'routeType'
  | 'routeColor'
  | 'routeTextColor'
>;

/** Rejects if the promise takes longer than ms. */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`no answer after ${ms} ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

const routeKey = (agencyId: string, sourceId: string): string =>
  `${agencyId}|${sourceId}`;

/**
 * The next departures per line at a few stops, for the dashboard. One OTP
 * query for all the stops, answers cached for SUMMARY_CACHE_TTL_MS and kept
 * longer as a timetable fallback for when OTP is down.
 */
@Injectable()
export class DeparturesSummaryService {
  private readonly logger = new Logger(DeparturesSummaryService.name);
  /** By OTP stop id. Shared by all the users of this instance. */
  private readonly snapshots = new Map<string, Snapshot>();

  constructor(
    @InjectRepository(Stop) private readonly stopsRepo: Repository<Stop>,
    @InjectRepository(Route) private readonly routesRepo: Repository<Route>,
    private readonly otpService: OtpService,
  ) {}

  async getSummary(
    query: DeparturesSummaryQueryDto,
  ): Promise<DeparturesSummaryResponseDto> {
    const hasPoint = query.lat !== undefined && query.lon !== undefined;
    if (hasPoint === (query.stops !== undefined)) {
      throw new BadRequestException('Send either lat and lon, or stops');
    }

    const generatedAt = new Date();
    const now = generatedAt.getTime();
    const stops = hasPoint
      ? await this.findNearbyStops(query)
      : await this.findStopsByIds(query.stops ?? []);

    const loaded = await this.loadDepartures(
      stops.flatMap(({ otpStopId }) => (otpStopId ? [otpStopId] : [])),
      now,
    );
    const routes = await this.findRoutes(stops, loaded);

    return {
      generatedAt,
      stops: stops.map((item) =>
        this.toStopSummary(
          item,
          item.otpStopId ? loaded.get(item.otpStopId) : undefined,
          routes,
          now,
          query.departuresPerLine,
        ),
      ),
    };
  }

  /** The stops nearest to the point, within the radius. */
  private async findNearbyStops(
    query: DeparturesSummaryQueryDto,
  ): Promise<StopToSummarize[]> {
    const { entities, raw } = await this.stopsRepo
      .createQueryBuilder('stop')
      .innerJoinAndSelect('stop.agency', 'agency')
      .innerJoin('stop.location', 'location')
      .addSelect(`ST_Distance(location.geom, ${POINT})`, 'distance')
      .where(`ST_DWithin(location.geom, ${POINT}, :radius)`)
      .setParameters({ lat: query.lat, lon: query.lon, radius: query.radius })
      .orderBy('distance', 'ASC')
      .limit(query.maxStops)
      .getRawAndEntities<{ stop_location_id: string; distance: number }>();

    const distanceOf = new Map(
      raw.map((row) => [row.stop_location_id, Math.round(row.distance)]),
    );
    return entities.map((stop) =>
      toStopToSummarize(stop, distanceOf.get(stop.locationId) ?? null),
    );
  }

  /** The given stops in the given order, without the unknown ones. */
  private async findStopsByIds(ids: string[]): Promise<StopToSummarize[]> {
    const unique = [...new Set(ids)];
    const stops = await this.stopsRepo.find({
      relations: { agency: true },
      where: { locationId: In(unique) },
    });
    const byId = new Map(stops.map((stop) => [stop.locationId, stop]));
    return unique.flatMap((id) => {
      const stop = byId.get(id);
      return stop ? [toStopToSummarize(stop, null)] : [];
    });
  }

  /**
   * The departures of each stop: cached if fresh, else from OTP in one
   * query. If OTP fails, the last answer of each stop (up to
   * SUMMARY_FALLBACK_MAX_AGE_MS old) as not fresh; never throws.
   */
  private async loadDepartures(
    otpStopIds: string[],
    now: number,
  ): Promise<Map<string, Loaded>> {
    const loaded = new Map<string, Loaded>();
    const missing: string[] = [];
    for (const id of new Set(otpStopIds)) {
      const snapshot = this.snapshots.get(id);
      if (snapshot && now - snapshot.fetchedAt < SUMMARY_CACHE_TTL_MS) {
        loaded.set(id, { ...snapshot, fresh: true });
      } else {
        missing.push(id);
      }
    }
    if (missing.length === 0) {
      return loaded;
    }

    try {
      const data = await withTimeout(
        this.otpService.graphql<StopsDeparturesQueryResult>(
          STOPS_DEPARTURES_QUERY,
          {
            ids: missing,
            startTime: Math.floor(now / 1000),
            timeRange: TIME_RANGE_SECONDS,
            numberOfDepartures: DEPARTURES_PER_PATTERN,
          },
        ),
        SUMMARY_OTP_TIMEOUT_MS,
      );
      const patternsOf = new Map(
        (data.stops ?? []).flatMap((stop) =>
          stop ? [[stop.gtfsId, stop.stoptimesForPatterns ?? []] as const] : [],
        ),
      );
      for (const id of missing) {
        // A stop OTP does not know has no departures
        const snapshot = { fetchedAt: now, patterns: patternsOf.get(id) ?? [] };
        this.snapshots.set(id, snapshot);
        loaded.set(id, { ...snapshot, fresh: true });
      }
    } catch (error) {
      this.logger.warn(
        `Departures summary falls back to the timetable: ${String(error)}`,
      );
      for (const id of missing) {
        const snapshot = this.snapshots.get(id);
        if (
          snapshot &&
          now - snapshot.fetchedAt < SUMMARY_FALLBACK_MAX_AGE_MS
        ) {
          loaded.set(id, { ...snapshot, fresh: false });
        }
      }
    }
    this.evictOldSnapshots(now);
    return loaded;
  }

  private evictOldSnapshots(now: number): void {
    for (const [id, snapshot] of this.snapshots) {
      if (now - snapshot.fetchedAt >= SUMMARY_FALLBACK_MAX_AGE_MS) {
        this.snapshots.delete(id);
      }
    }
  }

  /** Our lines behind the OTP routes of the answers, in one query. */
  private async findRoutes(
    stops: StopToSummarize[],
    loaded: Map<string, Loaded>,
  ): Promise<Map<string, LineRoute>> {
    const sourceIds = new Set<string>();
    for (const { patterns } of loaded.values()) {
      for (const { pattern } of patterns) {
        const sourceId = fromOtpId(pattern.route.gtfsId)?.sourceId;
        if (sourceId) sourceIds.add(sourceId);
      }
    }
    if (sourceIds.size === 0) {
      return new Map();
    }
    const agencyIds = new Set(stops.map(({ stop }) => stop.agencyId));
    const routes = await this.routesRepo.find({
      select: {
        routeId: true,
        agencyId: true,
        sourceId: true,
        routeShortName: true,
        routeLongName: true,
        routeType: true,
        routeColor: true,
        routeTextColor: true,
      },
      where: { agencyId: In([...agencyIds]), sourceId: In([...sourceIds]) },
    });
    return new Map(
      routes.map((route) => [routeKey(route.agencyId, route.sourceId), route]),
    );
  }

  private toStopSummary(
    { stop, distance }: StopToSummarize,
    loaded: Loaded | undefined,
    routes: Map<string, LineRoute>,
    now: number,
    departuresPerLine: number,
  ): SummaryStopResponseDto {
    const summary: SummaryStopResponseDto = {
      stopId: stop.locationId,
      agencyId: stop.agencyId,
      stopName: stop.stopName,
      stopCode: stop.stopCode,
      distance,
      status: SummaryStatus.UNAVAILABLE,
      dataUpdatedAt: null,
      lines: [],
    };
    if (!loaded) {
      return summary;
    }
    summary.status = loaded.fresh
      ? SummaryStatus.OK
      : SummaryStatus.SCHEDULE_FALLBACK;
    summary.dataUpdatedAt = new Date(loaded.fetchedAt);

    const timezone = stop.agency.agencyTimezone;
    const lines = new Map<string, SummaryLineResponseDto>();
    for (const { pattern, stoptimes } of loaded.patterns) {
      const routeSourceId = fromOtpId(pattern.route.gtfsId)?.sourceId;
      // A line of another agency at the same stop, or not in our database
      const route = routeSourceId
        ? routes.get(routeKey(stop.agencyId, routeSourceId))
        : undefined;
      if (!route) {
        continue;
      }
      const line = lines.get(route.routeId) ?? toLine(route);
      lines.set(route.routeId, line);

      for (const stoptime of stoptimes) {
        // The fallback is the timetable: realtime from then is not trusted
        const isRealtime = loaded.fresh && stoptime.realtime;
        if (isRealtime && stoptime.realtimeState === 'CANCELED') {
          continue;
        }
        const tripSourceId = fromOtpId(stoptime.trip.gtfsId)?.sourceId;
        if (!tripSourceId) {
          continue;
        }
        const { serviceDay } = stoptime;
        const departureTime = otpTime(
          serviceDay,
          isRealtime ? stoptime.realtimeDeparture : stoptime.scheduledDeparture,
        );
        // Gone since the answer was read
        if (departureTime.getTime() < now) {
          continue;
        }
        // The service day starts at noon minus 12 h, which is not midnight
        // when the clocks change: noon always falls on the service date
        const serviceDate = toServiceDate(otpTime(serviceDay, NOON), timezone);
        const otpDirection = stoptime.trip.directionId;

        line.departures.push({
          journeyId: encodeJourneyId(tripSourceId, serviceDate),
          headsign: stoptime.headsign ?? stoptime.trip.tripHeadsign,
          directionId: otpDirection == null ? null : otpDirection === '1',
          departureTime,
          minutesRemaining: Math.floor(
            (departureTime.getTime() - now) / MINUTE_MS,
          ),
          isRealtime,
          delayMinutes: isRealtime
            ? Math.round(
                (stoptime.realtimeDeparture - stoptime.scheduledDeparture) / 60,
              )
            : null,
        });
      }
    }

    const byTime = (
      a: SummaryDepartureResponseDto,
      b: SummaryDepartureResponseDto,
    ): number => a.departureTime.getTime() - b.departureTime.getTime();
    for (const line of lines.values()) {
      line.departures = line.departures
        .sort(byTime)
        .slice(0, departuresPerLine);
    }
    summary.lines = [...lines.values()]
      .filter((line) => line.departures.length > 0)
      .sort((a, b) => byTime(a.departures[0], b.departures[0]));
    return summary;
  }
}

function toStopToSummarize(
  stop: Stop,
  distance: number | null,
): StopToSummarize {
  const feedId = stop.agency.otpFeedId;
  return {
    stop,
    distance,
    otpStopId: feedId ? toOtpId(feedId, stop.sourceId) : null,
  };
}

function toLine(route: LineRoute): SummaryLineResponseDto {
  return {
    routeId: route.routeId,
    routeShortName: route.routeShortName,
    routeLongName: route.routeLongName,
    routeType: route.routeType,
    routeColor: route.routeColor,
    routeTextColor: route.routeTextColor,
    departures: [],
  };
}
