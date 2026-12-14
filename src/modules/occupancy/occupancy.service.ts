import {
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, MoreThan, Repository } from 'typeorm';
import {
  decodeJourneyId,
  type JourneyKey,
} from '../../common/helpers/journey-id.helper';
import {
  serviceDatesAt,
  toServiceDate,
} from '../../common/helpers/service-time.helper';
import { OccupancyReport } from '../../database/entities/community/occupancy-report.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { toOtpId } from '../otp/otp-id.helper';
import { OtpService } from '../otp/otp.service';
import { CreateOccupancyReportDto } from './dto/create-occupancy-report.dto';
import { OccupancyEstimateDto } from './dto/occupancy-estimate.dto';
import { OccupancyReportErrorCode } from './enums/occupancy-report-error-code.enum';
import { estimateOccupancy } from './occupancy-estimate';
import {
  MIN_REPORT_INTERVAL_MS,
  OCCUPANCY_WINDOW_MS,
} from './occupancy.constants';

const DAY_MS = 24 * 60 * 60 * 1000;

const TRIP_QUERY = `
  query OccupancyTrip($id: String!, $serviceDate: LocalDate!) {
    trip(id: $id) {
      route { gtfsId }
      onServiceDate(date: $serviceDate) { serviceDate }
    }
  }
`;

interface TripQueryResult {
  trip: {
    route: { gtfsId: string };
    /** Null when the trip does not run that day. */
    onServiceDate: { serviceDate: string } | null;
  } | null;
}

/** What an estimate is about: a trip of a line or, without it, the line. */
export interface OccupancyTarget {
  routeId: string;
  journey: JourneyKey | null;
}

@Injectable()
export class OccupancyService {
  constructor(
    @InjectRepository(OccupancyReport)
    private readonly reportsRepo: Repository<OccupancyReport>,
    @InjectRepository(Route) private readonly routesRepo: Repository<Route>,
    @InjectRepository(Stop) private readonly stopsRepo: Repository<Stop>,
    private readonly otpService: OtpService,
  ) {}

  /**
   * Saves how full the user says a trip or a line is, and returns its new
   * estimate. 404 if the line, the trip or the stop is unknown, 429 if the
   * user reported the same trip or line in the last MIN_REPORT_INTERVAL_MS.
   */
  async report(
    userId: string,
    dto: CreateOccupancyReportDto,
    now = new Date(),
  ): Promise<OccupancyEstimateDto> {
    const { agencyId, routeId, stopId } = dto;
    const route = await this.routesRepo.findOne({
      where: { routeId, agencyId },
      relations: { agency: true },
    });
    if (!route) {
      throw new NotFoundException(
        `Line ${routeId} not found in agency ${agencyId}`,
      );
    }
    if (
      stopId &&
      !(await this.stopsRepo.existsBy({ locationId: stopId, agencyId }))
    ) {
      // The app takes a 404 that does not mention the line, the trip or the
      // vehicle as a missing endpoint
      throw new NotFoundException(
        `Line ${routeId} has no stop ${stopId} in its agency`,
      );
    }
    const journey =
      dto.journeyId == null
        ? null
        : await this.findJourney(route, dto.journeyId, now);
    const target: OccupancyTarget = { routeId, journey };
    await this.assertNotReportedRecently(userId, target, now);

    await this.reportsRepo.insert({
      userId,
      routeId,
      tripSourceId: journey?.tripSourceId ?? null,
      serviceDate: journey?.serviceDate ?? null,
      // /vehicles gives '' for a vehicle without id
      vehicleId: dto.vehicleId || null,
      stopId: stopId ?? null,
      level: dto.level,
      reportedAt: now,
    });
    const [estimate] = await this.estimate([target], now);
    // Never null: the report just saved counts
    return estimate!;
  }

  /**
   * Occupancy of each target according to the recent reports, in the same
   * order; null where there are none. One query for all of them.
   *
   * A trip only takes its own reports; a line takes those of its trips too.
   */
  async estimate(
    targets: OccupancyTarget[],
    now = new Date(),
  ): Promise<(OccupancyEstimateDto | null)[]> {
    if (targets.length === 0) {
      return [];
    }
    const reports = await this.reportsRepo.find({
      where: {
        routeId: In([...new Set(targets.map(({ routeId }) => routeId))]),
        reportedAt: MoreThan(new Date(now.getTime() - OCCUPANCY_WINDOW_MS)),
      },
    });
    return targets.map(({ routeId, journey }) =>
      estimateOccupancy(
        reports.filter(
          (report) =>
            report.routeId === routeId &&
            (!journey ||
              (report.tripSourceId === journey.tripSourceId &&
                report.serviceDate === journey.serviceDate)),
        ),
        now,
      ),
    );
  }

  /**
   * The trip a journeyId stands for. Trips are not synced, so OTP says
   * whether it exists, is of the line and runs that day: 404 if not.
   */
  private async findJourney(
    route: Route,
    journeyId: string,
    now: Date,
  ): Promise<JourneyKey> {
    const { otpFeedId, agencyTimezone } = route.agency;
    const journey = decodeJourneyId(journeyId);
    // The departures shown late at night can be of tomorrow
    const serviceDates = [
      ...serviceDatesAt(now, agencyTimezone),
      toServiceDate(new Date(now.getTime() + DAY_MS), agencyTimezone),
    ];
    if (journey && otpFeedId && serviceDates.includes(journey.serviceDate)) {
      const { trip } = await this.otpService.graphql<TripQueryResult>(
        TRIP_QUERY,
        {
          id: toOtpId(otpFeedId, journey.tripSourceId),
          serviceDate: journey.serviceDate,
        },
      );
      if (
        trip?.onServiceDate &&
        trip.route.gtfsId === toOtpId(otpFeedId, route.sourceId)
      ) {
        return journey;
      }
    }
    throw new NotFoundException(
      `Journey ${journeyId} not found in line ${route.routeId}`,
    );
  }

  /**
   * 429 if the user reported the target in MIN_REPORT_INTERVAL_MS. Two
   * reports sent at once can both get through, which does no harm: the
   * estimate takes one per user.
   */
  private async assertNotReportedRecently(
    userId: string,
    { routeId, journey }: OccupancyTarget,
    now: Date,
  ): Promise<void> {
    const reported = await this.reportsRepo.existsBy({
      userId,
      routeId,
      tripSourceId: journey?.tripSourceId ?? IsNull(),
      serviceDate: journey?.serviceDate ?? IsNull(),
      reportedAt: MoreThan(new Date(now.getTime() - MIN_REPORT_INTERVAL_MS)),
    });
    if (reported) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          errorCode: OccupancyReportErrorCode.RATE_LIMITED,
          message: 'You reported this a moment ago, try again later',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}
