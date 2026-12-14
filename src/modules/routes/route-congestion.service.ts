import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../config/env.validation';
import { ApropClient } from '../aprop/aprop.client';
import { worstLevel } from '../aprop/helpers/congestion.helper';
import type {
  CongestionEstimate,
  CongestionLocation,
} from '../aprop/interfaces/congestion.interface';
import type { CongestionResponseDto } from './dto/congestion-response.dto';
import type { RouteResponseDto } from './dto/route-response.dto';
import type { TransitStretchResponseDto } from './dto/stretch-response.dto';
import {
  type PenaltyWeights,
  roundPenalty,
  routePenaltyMin,
} from './helpers/congestion-penalty.helper';
import {
  type KeyStop,
  keyStopId,
  keyStopsOf,
} from './helpers/key-stops.helper';

/**
 * Adds the crowds AProp! expects at the key stops of the routes (boarding,
 * transfers, alighting) and works out how much each route is penalized
 * when sorting. One request to AProp! for all the routes.
 */
@Injectable()
export class RouteCongestionService {
  private readonly logger = new Logger(RouteCongestionService.name);
  private readonly weights: PenaltyWeights;

  constructor(
    private readonly aprop: ApropClient,
    config: ConfigService<EnvironmentVariables, true>,
  ) {
    this.weights = {
      transferMin: config.get('CONGESTION_PENALTY_TRANSFER_MIN', {
        infer: true,
      }),
      boardMin: config.get('CONGESTION_PENALTY_BOARD_MIN', { infer: true }),
      alightMin: config.get('CONGESTION_PENALTY_ALIGHT_MIN', { infer: true }),
      maxMin: config.get('CONGESTION_PENALTY_MAX_MIN', { infer: true }),
    };
  }

  /**
   * Writes `congestionLevel`, `congestionPenaltyMin` and the congestion of
   * the key stops into the routes that have data, and returns the penalty
   * of each of them in minutes (unrounded). Routes without data are left
   * untouched and are missing from the map (penalty 0). Never throws.
   */
  async annotate(
    routes: readonly RouteResponseDto[],
  ): Promise<Map<RouteResponseDto, number>> {
    const penalties = new Map<RouteResponseDto, number>();
    if (!this.aprop.isConfigured()) return penalties;
    try {
      const stopsOf = routes.map(keyStopsOf);
      const locations: CongestionLocation[] = [];
      let start = Infinity;
      let end = -Infinity;
      stopsOf.forEach((stops, i) => {
        if (stops.length === 0) return;
        start = Math.min(start, Date.parse(routes[i].startTime));
        end = Math.max(end, Date.parse(routes[i].endTime));
        stops.forEach((stop, n) =>
          locations.push({
            id: keyStopId(i, stop, n),
            latitude: stop.latitude,
            longitude: stop.longitude,
          }),
        );
      });
      if (locations.length === 0) return penalties;

      const estimates = await this.aprop.estimate(locations, {
        start: new Date(start),
        end: new Date(end),
      });
      if (estimates.size === 0) return penalties;

      routes.forEach((route, i) => {
        const penalty = this.apply(route, i, stopsOf[i], estimates);
        if (penalty !== null) penalties.set(route, penalty);
      });
    } catch (error) {
      // Congestion only reorders: /routes must answer without it
      this.logger.warn(
        `Routes left without congestion: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    return penalties;
  }

  /** Fills one route; its penalty, or null if none of its stops has data. */
  private apply(
    route: RouteResponseDto,
    routeIndex: number,
    stops: KeyStop[],
    estimates: Map<string, CongestionEstimate>,
  ): number | null {
    const found: { stop: KeyStop; estimate: CongestionEstimate }[] = [];
    stops.forEach((stop, n) => {
      const estimate = estimates.get(keyStopId(routeIndex, stop, n));
      if (estimate) found.push({ stop, estimate });
    });
    if (found.length === 0) return null;

    for (const { stop, estimate } of found) {
      const congestion = (): CongestionResponseDto => ({
        level: estimate.level,
        factor: estimate.factor,
        eventsCount: estimate.eventsCount,
      });
      if (stop.boardingStretch !== null) {
        this.transit(route, stop.boardingStretch).boardingCongestion =
          congestion();
      }
      if (stop.alightingStretch !== null) {
        this.transit(route, stop.alightingStretch).alightingCongestion =
          congestion();
      }
    }

    const penalty = routePenaltyMin(
      found.map(({ stop, estimate }) => ({
        role: stop.role,
        factor: estimate.factor,
      })),
      this.weights,
    );
    route.congestionLevel =
      worstLevel(found.map(({ estimate }) => estimate.level)) ?? undefined;
    route.congestionPenaltyMin = roundPenalty(penalty);
    return penalty;
  }

  /** keyStopsOf only points at public transport stretches. */
  private transit(
    route: RouteResponseDto,
    index: number,
  ): TransitStretchResponseDto {
    return route.stretches[index] as TransitStretchResponseDto;
  }
}
