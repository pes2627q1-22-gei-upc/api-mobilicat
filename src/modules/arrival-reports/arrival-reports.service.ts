import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import { isUniqueViolation } from '../../common/helpers/unique-violation.helper';
import type { EnvironmentVariables } from '../../config/env.validation';
import { ArrivalReport } from '../../database/entities/community/arrival-report.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { StopRoute } from '../../database/entities/gtfs/stop-route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import {
  TArrivalMatchMethod,
  TArrivalReportStatus,
} from '../../database/enums';
import { toOtpId } from '../otp/otp-id.helper';
import { OtpService } from '../otp/otp.service';
import {
  ARRIVAL_CANDIDATES_QUERY,
  type ArrivalCandidatesQueryResult,
  toCandidates,
} from './arrival-candidates';
import { callKey, matchCall } from './arrival-matcher';
import {
  CANDIDATES_AFTER_MS,
  CANDIDATES_BEFORE_MS,
  COMMUNITY_FEED_IDS,
  MAX_CALLS_PER_PATTERN,
  MAX_LATE_MS,
  RATE_LIMIT_MAX,
  RATE_LIMIT_WINDOW_MS,
} from './arrival-reports.constants';
import { ArrivalReportResponseDto } from './dto/arrival-report-response.dto';
import { CreateArrivalReportDto } from './dto/create-arrival-report.dto';
import { ArrivalReportErrorCode } from './enums/arrival-report-error-code.enum';

const UNIQUE_CALL = 'uq_arrival_reports_user_call';

@Injectable()
export class ArrivalReportsService {
  private readonly minReports: number;

  constructor(
    @InjectRepository(ArrivalReport)
    private readonly reportsRepo: Repository<ArrivalReport>,
    @InjectRepository(Route) private readonly routesRepo: Repository<Route>,
    @InjectRepository(Stop) private readonly stopsRepo: Repository<Stop>,
    @InjectRepository(StopRoute)
    private readonly stopRoutesRepo: Repository<StopRoute>,
    private readonly otpService: OtpService,
    config: ConfigService<EnvironmentVariables, true>,
  ) {
    this.minReports = config.get('ARRIVAL_REPORTS_MIN_REPORTS', {
      infer: true,
    });
  }

  /**
   * Saves "a vehicle of this line has just arrived at this stop", tied to
   * the call it most likely was (see matchCall).
   */
  async create(
    userId: string,
    dto: CreateArrivalReportDto,
    now = new Date(),
  ): Promise<ArrivalReportResponseDto> {
    const route = await this.routesRepo.findOne({
      where: { routeId: dto.routeId },
      relations: { agency: true },
    });
    if (!route) {
      throw new NotFoundException(`Line ${dto.routeId} not found`);
    }
    const stop = await this.stopsRepo.findOneBy({ locationId: dto.stopId });
    if (!stop) {
      throw new NotFoundException(`Stop ${dto.stopId} not found`);
    }
    const callsAtStop =
      stop.agencyId === route.agencyId &&
      (await this.stopRoutesRepo.existsBy({
        stopId: dto.stopId,
        routeId: dto.routeId,
      }));
    if (!callsAtStop) {
      throw new UnprocessableEntityException(
        'The line does not call at the stop',
        { errorCode: ArrivalReportErrorCode.ROUTE_NOT_AT_STOP },
      );
    }
    const { agency } = route;
    const feedId = agency.otpFeedId;
    if (!feedId || !COMMUNITY_FEED_IDS.includes(feedId)) {
      throw new UnprocessableEntityException(
        'Arrival reports are not available for this operator yet',
        { errorCode: ArrivalReportErrorCode.AGENCY_NOT_SUPPORTED },
      );
    }
    await this.assertRateLimit(userId, now);

    const result = await this.otpService.graphql<ArrivalCandidatesQueryResult>(
      ARRIVAL_CANDIDATES_QUERY,
      {
        id: toOtpId(feedId, stop.sourceId),
        startTime: Math.floor((now.getTime() - CANDIDATES_BEFORE_MS) / 1000),
        timeRange: (CANDIDATES_BEFORE_MS + CANDIDATES_AFTER_MS) / 1000,
        numberOfDepartures: MAX_CALLS_PER_PATTERN,
      },
    );
    const candidates = toCandidates(
      result,
      toOtpId(feedId, route.sourceId),
      dto.directionId,
      agency.agencyTimezone,
    );
    // Reports of the line at the stop that can still be about a candidate
    const priorReports = await this.reportsRepo.find({
      where: {
        stopId: dto.stopId,
        routeId: dto.routeId,
        observedAt: MoreThan(
          new Date(now.getTime() - CANDIDATES_BEFORE_MS - MAX_LATE_MS),
        ),
      },
    });

    const match = matchCall(candidates, priorReports, now);
    if (!match) {
      throw new UnprocessableEntityException(
        'No vehicle of the line was expected at the stop around now',
        { errorCode: ArrivalReportErrorCode.NO_MATCHING_TRIP },
      );
    }
    const { call } = match;
    const key = callKey(call);
    if (
      priorReports.some(
        (report) => report.userId === userId && callKey(report) === key,
      )
    ) {
      throw this.alreadyReported();
    }

    let report = this.reportsRepo.create({
      userId,
      routeId: dto.routeId,
      stopId: dto.stopId,
      directionId: dto.directionId ?? null,
      tripSourceId: call.tripSourceId,
      serviceDate: call.serviceDate,
      stopSequence: call.stopSequence,
      scheduledAt: call.scheduledArrival,
      scheduledDepartureAt: call.scheduledDeparture,
      // No official realtime for the community feeds (phase 1)
      officialExpectedAt: null,
      observedAt: now,
      vehicleId: null,
      reportedVehicleLabel: null,
      matchMethod: TArrivalMatchMethod.TIME,
      isAmbiguous: match.isAmbiguous,
      status: TArrivalReportStatus.PENDING,
    });
    try {
      report = await this.reportsRepo.save(report);
    } catch (error) {
      // The same report sent twice at once
      if (isUniqueViolation(error, UNIQUE_CALL)) {
        throw this.alreadyReported();
      }
      throw error;
    }
    report.status = await this.publishIfEnough(report);

    return {
      reportId: report.reportId,
      routeId: report.routeId,
      stopId: report.stopId,
      tripSourceId: report.tripSourceId,
      serviceDate: report.serviceDate,
      stopSequence: report.stopSequence,
      headsign: call.headsign,
      scheduledArrival: report.scheduledAt,
      observedAt: report.observedAt,
      delaySeconds: Math.round(
        (report.observedAt.getTime() - report.scheduledAt.getTime()) / 1000,
      ),
      isAmbiguous: report.isAmbiguous,
      status: report.status,
    };
  }

  /** 429 if the user sent RATE_LIMIT_MAX reports in the window. */
  private async assertRateLimit(userId: string, now: Date): Promise<void> {
    const recent = await this.reportsRepo.countBy({
      userId,
      createdAt: MoreThan(new Date(now.getTime() - RATE_LIMIT_WINDOW_MS)),
    });
    if (recent >= RATE_LIMIT_MAX) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          errorCode: ArrivalReportErrorCode.RATE_LIMITED,
          message: 'Too many arrival reports, try again later',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /**
   * Marks the reports of the call PUBLISHED once there are
   * ARRIVAL_REPORTS_MIN_REPORTS of them. The feed applies the same rule on
   * its own; the status is what the user and later scoring see.
   */
  private async publishIfEnough(
    report: ArrivalReport,
  ): Promise<TArrivalReportStatus> {
    const call = {
      routeId: report.routeId,
      tripSourceId: report.tripSourceId,
      serviceDate: report.serviceDate,
      stopSequence: report.stopSequence,
    };
    const count = await this.reportsRepo.countBy(call);
    if (count < this.minReports) {
      return TArrivalReportStatus.PENDING;
    }
    await this.reportsRepo.update(
      { ...call, status: TArrivalReportStatus.PENDING },
      { status: TArrivalReportStatus.PUBLISHED },
    );
    return TArrivalReportStatus.PUBLISHED;
  }

  private alreadyReported(): ConflictException {
    return new ConflictException(
      'You already reported this vehicle at this stop',
      { errorCode: ArrivalReportErrorCode.ALREADY_REPORTED },
    );
  }
}
