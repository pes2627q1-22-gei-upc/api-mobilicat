import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { encodeJourneyId } from '../../common/helpers/journey-id.helper';
import { toServiceDate } from '../../common/helpers/service-time.helper';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { DelayPredictionService } from '../delays/delay-prediction.service';
import { REALTIME_FEEDS } from '../delays/delays.constants';
import { fromOtpId, toOtpId } from '../otp/otp-id.helper';
import { OtpService } from '../otp/otp.service';
import { ProvidersService } from '../providers/providers.service';
import { DepartureBoardResponseDto } from './dto/departure-board-response.dto';
import { DepartureEventResponseDto } from './dto/departure-event-response.dto';
import { DeparturesQueryDto } from './dto/departures-query.dto';
import { CoverageStatus } from './enums/coverage-status.enum';
import { DepartureStatus } from './enums/departure-status.enum';
import { RealtimeStatus } from './enums/realtime-status.enum';
import { TimeSource } from './enums/time-source.enum';

const MAX_AHEAD_MS = 24 * 60 * 60 * 1000;

const NOON = 12 * 60 * 60;

// By pattern, so that the lines of other agencies at a shared stop and the
// lines left out by the filters do not use up numberOfDepartures
const DEPARTURES_QUERY = `
  query StopDepartures(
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

interface OtpStoptime {
  serviceDay: number;
  scheduledArrival: number;
  scheduledDeparture: number;
  realtimeArrival: number;
  realtimeDeparture: number;
  realtime: boolean;
  realtimeState: 'SCHEDULED' | 'UPDATED' | 'CANCELED' | 'ADDED' | 'MODIFIED';
  stopPosition: number;
  headsign: string | null;
  trip: {
    gtfsId: string;
    /** "0", "1", or null when the feed gives no direction_id. */
    directionId: string | null;
    tripHeadsign: string | null;
  };
}

/** The next departures of one pattern (a variant of a line) at the stop. */
interface OtpPatternStoptimes {
  pattern: { route: { gtfsId: string } };
  stoptimes: OtpStoptime[];
}

interface DeparturesQueryResult {
  stop: { stoptimesForPatterns: OtpPatternStoptimes[] } | null;
}

/** A departure of one of our lines, before it becomes a response. */
interface Call {
  routeId: string;
  tripSourceId: string;
  directionId: boolean | null;
  stoptime: OtpStoptime;
}

/** An OTP time (service day + seconds) as a Date. */
function otpTime(serviceDay: number, seconds: number): Date {
  return new Date((serviceDay + seconds) * 1000);
}

/** Best known departure in seconds since the epoch, as OTP sorts them. */
function departureOf(stoptime: OtpStoptime): number {
  return (
    stoptime.serviceDay +
    (stoptime.realtime
      ? stoptime.realtimeDeparture
      : stoptime.scheduledDeparture)
  );
}

@Injectable()
export class DeparturesService {
  constructor(
    @InjectRepository(Stop) private readonly stopsRepo: Repository<Stop>,
    @InjectRepository(Route) private readonly routesRepo: Repository<Route>,
    private readonly providersService: ProvidersService,
    private readonly otpService: OtpService,
    private readonly predictions: DelayPredictionService,
  ) {}

  //used by /departures/:agencyId/:stopId
  async getBoard(
    agencyId: string,
    stopId: string,
    query: DeparturesQueryDto,
  ): Promise<DepartureBoardResponseDto> {
    const agency = await this.providersService.findOneOrFail(agencyId);
    const stop = await this.stopsRepo.findOneBy({
      locationId: stopId,
      agencyId,
    });
    if (!stop) {
      throw new NotFoundException(`Stop ${stopId} not found`);
    }
    if (query.cursor) {
      throw new BadRequestException('Paging with cursor is not supported yet');
    }

    const generatedAt = new Date();
    const from = query.at ? new Date(query.at) : generatedAt;
    if (from.getTime() - generatedAt.getTime() > MAX_AHEAD_MS) {
      throw new BadRequestException('at must be within the next 24 h');
    }
    const until = new Date(from.getTime() + query.windowMinutes * 60 * 1000);

    const board: DepartureBoardResponseDto = {
      agencyId,
      stopId,
      generatedAt,
      timezone: agency.agencyTimezone,
      interval: { from, until },
      coverage: {
        status: CoverageStatus.UNSUPPORTED,
        complete: false,
        from: null,
        until: null,
        scheduleUpdatedAt: null,
        realtimeStatus: RealtimeStatus.UNAVAILABLE,
        realtimeUpdatedAt: null,
      },
      departures: [],
      truncated: false,
      nextCursor: null,
    };

    // An agency that is not in OTP has no timetables there
    if (!agency.otpFeedId) {
      return board;
    }
    board.coverage = {
      status: CoverageStatus.SUPPORTED,
      complete: true,
      from,
      until,
      scheduleUpdatedAt: null,
      realtimeStatus: REALTIME_FEEDS.includes(agency.otpFeedId)
        ? RealtimeStatus.LIVE
        : RealtimeStatus.UNAVAILABLE,
      realtimeUpdatedAt: null,
    };

    const data = await this.otpService.graphql<DeparturesQueryResult>(
      DEPARTURES_QUERY,
      {
        id: toOtpId(agency.otpFeedId, stop.sourceId),
        startTime: Math.floor(from.getTime() / 1000),
        timeRange: query.windowMinutes * 60,
        // One more than the limit, to know whether there are more
        numberOfDepartures: query.limit + 1,
      },
    );
    const patterns = data.stop?.stoptimesForPatterns ?? [];

    // OTP route ids → our lines, in one query. trips are not synced from
    // OTP, so the line, direction and headsign of a trip come from OTP
    const routeSourceIds = patterns
      .map(({ pattern }) => fromOtpId(pattern.route.gtfsId)?.sourceId)
      .filter((id): id is string => id !== undefined);
    const routes = await this.routesRepo.find({
      select: { routeId: true, sourceId: true },
      where: { agencyId, sourceId: In(routeSourceIds) },
    });
    const routeIdBySourceId = new Map(
      routes.map((route) => [route.sourceId, route.routeId]),
    );

    const calls: Call[] = [];
    for (const { pattern, stoptimes } of patterns) {
      const routeSourceId = fromOtpId(pattern.route.gtfsId)?.sourceId;
      const routeId = routeSourceId
        ? routeIdBySourceId.get(routeSourceId)
        : undefined;
      // A line of another agency at the same stop, or not in our database
      if (!routeId) {
        continue;
      }
      if (query.routeId && routeId !== query.routeId) {
        continue;
      }
      for (const stoptime of stoptimes) {
        const tripSourceId = fromOtpId(stoptime.trip.gtfsId)?.sourceId;
        if (!tripSourceId) {
          continue;
        }
        const otpDirection = stoptime.trip.directionId;
        const directionId = otpDirection == null ? null : otpDirection === '1';
        if (
          query.directionId !== undefined &&
          directionId !== query.directionId
        ) {
          continue;
        }
        calls.push({ routeId, tripSourceId, directionId, stoptime });
      }
    }
    // Each pattern brings its own first departures, in no particular order
    calls.sort((a, b) => departureOf(a.stoptime) - departureOf(b.stoptime));

    const departures: DepartureEventResponseDto[] = [];
    for (const call of calls.slice(0, query.limit)) {
      const { stoptime, tripSourceId } = call;
      const { serviceDay, realtime } = stoptime;
      // The service day starts at noon minus 12 h, which is not midnight
      // when the clocks change: noon always falls on the service date
      const serviceDate = toServiceDate(
        otpTime(serviceDay, NOON),
        agency.agencyTimezone,
      );
      const journeyId = encodeJourneyId(tripSourceId, serviceDate);
      const scheduledDeparture = otpTime(
        serviceDay,
        stoptime.scheduledDeparture,
      );
      const realtimeDeparture = realtime
        ? otpTime(serviceDay, stoptime.realtimeDeparture)
        : null;

      departures.push({
        id: `${journeyId}:${stoptime.stopPosition}`,
        journeyId,
        tripId: null,
        tripSourceId,
        serviceDate,
        routeId: call.routeId,
        directionId: call.directionId,
        headsign: stoptime.headsign ?? stoptime.trip.tripHeadsign,
        stopId,
        stopSourceId: stop.sourceId,
        stopSequence: stoptime.stopPosition,
        scheduledArrival: otpTime(serviceDay, stoptime.scheduledArrival),
        scheduledDeparture,
        realtimeArrival: realtime
          ? otpTime(serviceDay, stoptime.realtimeArrival)
          : null,
        realtimeDeparture,
        effectiveTime: realtimeDeparture ?? scheduledDeparture,
        timeSource: realtime ? TimeSource.REALTIME : TimeSource.SCHEDULED,
        status:
          stoptime.realtimeState === 'CANCELED'
            ? DepartureStatus.CANCELLED
            : DepartureStatus.SCHEDULED,
        // OTP does not link a departure to its vehicle
        vehicleIds: [],
        predictionUpdatedAt: null,
        expectedDelay: null,
      });
    }

    // Where there is no realtime, the usual delay
    const scheduled = departures.filter(
      ({ timeSource, status }) =>
        timeSource === TimeSource.SCHEDULED &&
        status === DepartureStatus.SCHEDULED,
    );
    const delays = await this.predictions.predict(
      scheduled.map(({ routeId, effectiveTime }) => ({
        routeId,
        stopId,
        scheduledAt: effectiveTime!,
      })),
    );
    scheduled.forEach((departure, index) => {
      departure.expectedDelay = delays[index];
    });

    board.truncated = calls.length > query.limit;
    board.departures = departures;
    return board;
  }
}
