import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { encodeJourneyId } from '../../common/helpers/journey-id.helper';
import { toServiceDate } from '../../common/helpers/service-time.helper';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { Trip } from '../../database/entities/gtfs/trip.entity';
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

const REALTIME_FEEDS = new Set(['renfe', 'fgc', 'amb']);

const MAX_AHEAD_MS = 24 * 60 * 60 * 1000;

const DEPARTURES_QUERY = `
  query StopDepartures(
    $id: String!
    $startTime: Long!
    $timeRange: Int!
    $numberOfDepartures: Int!
  ) {
    stop(id: $id) {
      stoptimesWithoutPatterns(
        startTime: $startTime
        timeRange: $timeRange
        numberOfDepartures: $numberOfDepartures
        omitNonPickups: true
      ) {
        serviceDay
        scheduledArrival
        scheduledDeparture
        realtimeArrival
        realtimeDeparture
        realtime
        realtimeState
        stopPosition
        headsign
        trip { gtfsId }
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
  trip: { gtfsId: string };
}

interface DeparturesQueryResult {
  stop: { stoptimesWithoutPatterns: OtpStoptime[] } | null;
}

/** An OTP time (service day + seconds) as a Date. */
function otpTime(serviceDay: number, seconds: number): Date {
  return new Date((serviceDay + seconds) * 1000);
}

@Injectable()
export class DeparturesService {
  constructor(
    @InjectRepository(Stop) private readonly stopsRepo: Repository<Stop>,
    @InjectRepository(Trip) private readonly tripsRepo: Repository<Trip>,
    private readonly providersService: ProvidersService,
    private readonly otpService: OtpService,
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
      realtimeStatus: REALTIME_FEEDS.has(agency.otpFeedId)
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
    const stoptimes = data.stop?.stoptimesWithoutPatterns ?? [];

    // OTP trip ids → our trips, in one query
    const tripSourceIds = stoptimes
      .map((stoptime) => fromOtpId(stoptime.trip.gtfsId)?.sourceId)
      .filter((id): id is string => id !== undefined);
    const trips = await this.tripsRepo.find({
      select: {
        tripId: true,
        sourceId: true,
        routeId: true,
        directionId: true,
        tripHeadsign: true,
      },
      where: { agencyId, sourceId: In(tripSourceIds) },
    });
    const tripBySourceId = new Map(trips.map((trip) => [trip.sourceId, trip]));

    const departures: DepartureEventResponseDto[] = [];
    for (const stoptime of stoptimes) {
      const sourceId = fromOtpId(stoptime.trip.gtfsId)?.sourceId;
      const trip = sourceId ? tripBySourceId.get(sourceId) : undefined;
      // A trip that is in OTP but not in our database
      if (!trip) {
        continue;
      }
      if (query.routeId && trip.routeId !== query.routeId) {
        continue;
      }
      if (
        query.directionId !== undefined &&
        trip.directionId !== query.directionId
      ) {
        continue;
      }

      const { serviceDay, realtime } = stoptime;
      const serviceDate = toServiceDate(
        new Date(serviceDay * 1000),
        agency.agencyTimezone,
      );
      const journeyId = encodeJourneyId(trip.tripId, serviceDate);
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
        tripId: trip.tripId,
        serviceDate,
        routeId: trip.routeId,
        directionId: trip.directionId,
        headsign: stoptime.headsign ?? trip.tripHeadsign,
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
      });
    }

    board.truncated = departures.length > query.limit;
    board.departures = departures.slice(0, query.limit);
    return board;
  }
}
