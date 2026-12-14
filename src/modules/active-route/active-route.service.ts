import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThan, Repository } from 'typeorm';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { ActiveRoute } from '../../database/entities/user/active-route.entity';
import { toOtpId } from '../otp/otp-id.helper';
import { GRACE_MS, MAX_DURATION_MS } from './active-route.constants';
import { AffectationDetector } from './affectation-detector.service';
import type { ActiveRouteResponseDto } from './dto/active-route-response.dto';
import type {
  ActiveStretchDto,
  StartActiveRouteDto,
} from './dto/start-active-route.dto';
import { keysOf } from './helpers/notified-keys.helper';
import type { ActiveStretch } from './interfaces/active-route.interface';

/** The route each user is making now: start it, see it and finish it. */
@Injectable()
export class ActiveRouteService {
  constructor(
    @InjectRepository(ActiveRoute)
    private readonly activeRoutesRepo: Repository<ActiveRoute>,
    @InjectRepository(Route) private readonly routesRepo: Repository<Route>,
    @InjectRepository(Stop) private readonly stopsRepo: Repository<Stop>,
    private readonly detector: AffectationDetector,
  ) {}

  async start(
    userId: string,
    dto: StartActiveRouteDto,
  ): Promise<ActiveRouteResponseDto> {
    const now = new Date();
    const endsAt = new Date(dto.endsAt);
    if (endsAt <= now) {
      throw new BadRequestException('endsAt must be in the future');
    }
    if (endsAt.getTime() - now.getTime() > MAX_DURATION_MS) {
      throw new BadRequestException('endsAt can be at most 24 h from now');
    }

    const planned = {
      activeRouteId: randomUUID(),
      userId,
      destinationName: dto.destinationName,
      stretches: await this.withOtpIds(dto.stretches),
      affectations: [],
      notifiedKeys: [] as string[],
      startedAt: now,
      endsAt,
    };
    const [route] = await this.detector.detect([planned], now);
    // The app shows these when it starts: only the next ones are notified
    route.notifiedKeys = route.affectations.flatMap(keysOf);
    await this.activeRoutesRepo.upsert(route, ['userId']);
    return toResponse(route);
  }

  async find(userId: string): Promise<ActiveRouteResponseDto> {
    const route = await this.activeRoutesRepo.findOneBy({
      userId,
      endsAt: MoreThan(new Date(Date.now() - GRACE_MS)),
    });
    if (!route) throw new NotFoundException('There is no active route');
    return toResponse(route);
  }

  async finish(userId: string): Promise<void> {
    await this.activeRoutesRepo.delete({ userId });
  }

  /** Adds the OTP ids of the line and stops, to follow the trips later. */
  private async withOtpIds(
    stretches: ActiveStretchDto[],
  ): Promise<ActiveStretch[]> {
    const agencyColumns = { agencyId: true, otpFeedId: true };
    const [routes, stops] = await Promise.all([
      this.routesRepo.find({
        select: { routeId: true, sourceId: true, agency: agencyColumns },
        relations: { agency: true },
        where: { routeId: In(stretches.map(({ routeId }) => routeId)) },
      }),
      this.stopsRepo.find({
        select: { locationId: true, sourceId: true, agency: agencyColumns },
        relations: { agency: true },
        where: {
          locationId: In(
            stretches.flatMap(({ fromStopId, toStopId }) => [
              fromStopId,
              toStopId,
            ]),
          ),
        },
      }),
    ]);
    const otpIds = new Map<string, string>();
    for (const { routeId, sourceId, agency } of routes) {
      if (agency.otpFeedId) {
        otpIds.set(routeId, toOtpId(agency.otpFeedId, sourceId));
      }
    }
    for (const { locationId, sourceId, agency } of stops) {
      if (agency.otpFeedId) {
        otpIds.set(locationId, toOtpId(agency.otpFeedId, sourceId));
      }
    }

    return stretches.map((stretch) => {
      const routeId = otpIds.get(stretch.routeId);
      const fromStopId = otpIds.get(stretch.fromStopId);
      const toStopId = otpIds.get(stretch.toStopId);
      return {
        sequence: stretch.sequence,
        lineName: stretch.lineName,
        routeId: stretch.routeId,
        fromStopId: stretch.fromStopId,
        toStopId: stretch.toStopId,
        intermediateStopIds: stretch.intermediateStopIds,
        scheduledStartTime: stretch.scheduledStartTime,
        endTime: stretch.endTime,
        otp:
          routeId && fromStopId && toStopId
            ? { routeId, fromStopId, toStopId }
            : null,
      };
    });
  }
}

function toResponse(
  route: Pick<
    ActiveRoute,
    | 'activeRouteId'
    | 'destinationName'
    | 'startedAt'
    | 'endsAt'
    | 'affectations'
  >,
): ActiveRouteResponseDto {
  const { activeRouteId, destinationName, startedAt, endsAt, affectations } =
    route;
  return { activeRouteId, destinationName, startedAt, endsAt, affectations };
}
