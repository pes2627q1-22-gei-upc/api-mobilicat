import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { type FindOptionsOrder, In, Repository } from 'typeorm';
import { groupByAgency } from '../../common/helpers/group-by-agency.helper';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { fromOtpId, toOtpId } from '../otp/otp-id.helper';
import { OtpService } from '../otp/otp.service';
import { ProvidersService } from '../providers/providers.service';
import { toStopResponse } from '../stops/stops.service';
import { LineDetailResponseDto } from './dto/line-detail-response.dto';
import { LineDirectionResponseDto } from './dto/line-direction-response.dto';
import { LineGeometryResponseDto } from './dto/line-geometry-response.dto';
import { LineResponseDto } from './dto/line-response.dto';
import { toLineGeometryFeature } from './helpers/line-geometry.helper';
import { toLineResponse } from './helpers/line-response.helper';
import {
  directionOf,
  pickDirections,
  stopSourceIdsOf,
  withTramHeadsigns,
} from './helpers/otp-pattern.helper';
import type { RoutePatternsQueryResult } from './interfaces/route-patterns-query-result.interface';

// Same order as the lines of a stop in /stops/:agencyId/:stopId
const LINE_ORDER: FindOptionsOrder<Route> = {
  routeShortName: 'ASC',
  routeLongName: 'ASC',
};

const ROUTE_PATTERNS_QUERY = `
  query RoutePatterns($id: String!) {
    route(id: $id) {
      patterns {
        directionId
        headsign
        trips { gtfsId }
        stops { gtfsId name }
      }
    }
  }
`;

const ROUTE_GEOMETRY_QUERY = `
  query RouteGeometry($id: String!) {
    route(id: $id) {
      patterns {
        directionId
        headsign
        trips { gtfsId }
        stops { gtfsId name lat lon }
        patternGeometry { points }
      }
    }
  }
`;

@Injectable()
export class LinesService {
  constructor(
    @InjectRepository(Route) private readonly routesRepo: Repository<Route>,
    @InjectRepository(Stop) private readonly stopsRepo: Repository<Stop>,
    private readonly providersService: ProvidersService,
    private readonly otpService: OtpService,
  ) {}

  /** Summaries of the lines of every agency, grouped with groupByAgency. */
  async findAll(): Promise<Record<string, LineResponseDto[]>> {
    const routes = await this.routesRepo.find({ order: LINE_ORDER });
    return groupByAgency(routes.map(toLineResponse));
  }

  /** Summaries of the lines of one agency (404 if it does not exist). */
  async findByAgency(agencyId: string): Promise<LineResponseDto[]> {
    await this.providersService.findOneOrFail(agencyId);
    const routes = await this.routesRepo.find({
      where: { agencyId },
      order: LINE_ORDER,
    });
    return routes.map(toLineResponse);
  }

  /**
   * One line with its directions. trips and stop_times are not synced from
   * OTP, so the directions come from the OTP patterns of the route (see
   * pickDirections). shapes are not synced either, so shapeId is null.
   */
  async findOne(
    agencyId: string,
    routeId: string,
  ): Promise<LineDetailResponseDto> {
    const agency = await this.providersService.findOneOrFail(agencyId);
    const route = await this.routesRepo.findOneBy({ agencyId, routeId });
    if (!route) throw new NotFoundException(`Line ${routeId} not found`);

    const line = Object.assign(toLineResponse(route), {
      directions: [] as LineDirectionResponseDto[],
    });
    // An agency that is not in OTP has no patterns there
    if (!agency.otpFeedId) return line;

    const data = await this.otpService.graphql<RoutePatternsQueryResult>(
      ROUTE_PATTERNS_QUERY,
      { id: toOtpId(agency.otpFeedId, route.sourceId) },
    );
    const patterns = pickDirections(
      withTramHeadsigns(agency.otpFeedId, data.route?.patterns ?? []),
    );

    // OTP stop ids → our stops, in one query
    const stopSourceIds = stopSourceIdsOf(patterns);
    const stops =
      stopSourceIds.length === 0
        ? []
        : await this.stopsRepo.find({
            where: { agencyId, sourceId: In(stopSourceIds) },
          });
    const stopBySourceId = new Map(stops.map((stop) => [stop.sourceId, stop]));

    line.directions = patterns.map((pattern) => {
      const direction = directionOf(pattern);
      return {
        directionId: direction === null ? null : direction === 1,
        tripHeadsign: pattern.headsign,
        shapeId: null,
        // A stop that is in OTP but not in our database is left out
        stops: pattern.stops.flatMap((otpStop) => {
          const sourceId = fromOtpId(otpStop.gtfsId)?.sourceId;
          const stop = sourceId ? stopBySourceId.get(sourceId) : undefined;
          return stop ? [toStopResponse(stop)] : [];
        }),
      };
    });
    return line;
  }

  async findGeometry(
    agencyId: string,
    routeId: string,
  ): Promise<LineGeometryResponseDto> {
    const agency = await this.providersService.findOneOrFail(agencyId);
    const route = await this.routesRepo.findOneBy({ agencyId, routeId });
    if (!route) throw new NotFoundException(`Line ${routeId} not found`);

    const geometry: LineGeometryResponseDto = {
      type: 'FeatureCollection',
      features: [],
    };
    if (!agency.otpFeedId) return geometry;

    const data = await this.otpService.graphql<RoutePatternsQueryResult>(
      ROUTE_GEOMETRY_QUERY,
      { id: toOtpId(agency.otpFeedId, route.sourceId) },
    );
    const patterns = pickDirections(
      withTramHeadsigns(agency.otpFeedId, data.route?.patterns ?? []),
    );
    geometry.features = patterns.flatMap((pattern) => {
      const feature = toLineGeometryFeature(pattern);
      return feature ? [feature] : [];
    });
    return geometry;
  }

  /** Summaries of the given lines, for /live/full. */
  async findByIds(routeIds: string[]): Promise<LineResponseDto[]> {
    if (routeIds.length === 0) return [];

    const routes = await this.routesRepo.find({
      where: { routeId: In(routeIds) },
      order: LINE_ORDER,
    });
    return routes.map(toLineResponse);
  }
}
