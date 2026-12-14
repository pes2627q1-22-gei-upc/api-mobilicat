import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  In,
  LessThanOrEqual,
  MoreThanOrEqual,
  IsNull,
  Not,
  Repository,
} from 'typeorm';
import { Incident } from '../../database/entities/community/incident.entity';
import { TIncidentValidation } from '../../database/enums';
import type { OtpItinerary } from '../otp/interfaces/otp-plan.interface';
import { OtpService } from '../otp/otp.service';
import {
  DelayPredictionService,
  toExpectedDelay,
} from '../delays/delay-prediction.service';
import { RoutesQueryDto } from './dto/routes-query.dto';
import type { RouteResponseDto } from './dto/route-response.dto';
import { RoutesResponseDto } from './dto/routes-response.dto';
import type { TransitStretchResponseDto } from './dto/stretch-response.dto';
import { StretchMode } from './enums/stretch-mode.enum';
import { arrivalEstimateOf } from './helpers/arrival-estimate.helper';
import { toRoute, UnsupportedItineraryError } from './helpers/itinerary.mapper';
import { collectOtpIds } from './helpers/otp-id-lookup';
import {
  buildPlanSearches,
  type PlanSearch,
} from './helpers/plan-requests.helper';
import {
  comparePreference,
  compareRoutes,
  usesOnly,
} from './helpers/route-order.helper';
import {
  reliabilityOf,
  type RouteIncident,
} from './helpers/reliability.helper';
import { RouteCongestionService } from './route-congestion.service';
import { RouteIdsService } from './route-ids.service';

/** The 503 message: the docs never name the planner behind it. */
export const PLANNER_UNAVAILABLE = 'The route planner is not available';

@Injectable()
export class RoutesService {
  private readonly logger = new Logger(RoutesService.name);

  constructor(
    private readonly otpService: OtpService,
    private readonly routeIds: RouteIdsService,
    private readonly predictions: DelayPredictionService,
    @InjectRepository(Incident)
    private readonly incidentsRepo: Repository<Incident>,
    private readonly congestion: RouteCongestionService,
  ) {}

  /**
   * Plans routes from `query.from` to `query.to` with OpenTripPlanner
   * (planConnection), then maps the legs to stretches: ids to our UUIDs,
   * intermediate stops and alerts per stretch as OTP gives them. The first
   * `from` and the last `to` have a null name. Names and alert texts are
   * returned as the feeds give them (no translation). 503 if OTP is not
   * reachable.
   *
   * CAR and BIKE (own bike) are door to door: each is planned in its own
   * search, a single direct stretch, never mixed with transit. All routes
   * share `limit`.
   *
   * The result is sorted again: OTP puts street-only itineraries first and
   * breaks ties by generalized cost, but the docs promise earliest arrival
   * (DEPART_AT) or latest departure (ARRIVE_BY), then fewer transfers, then
   * less walking.
   *
   * Crowds expected at the key stops (AProp!) penalize a route by up to 10
   * minutes, only to sort it: no time changes and no route is dropped.
   * Without congestion data the order is the one above.
   */
  async plan(query: RoutesQueryDto): Promise<RoutesResponseDto> {
    const searches = buildPlanSearches(query, new Date());
    const results = await Promise.all(
      searches.map((search) => this.search(search)),
    );

    const lookup = await this.routeIds.resolve(
      collectOtpIds(results.flatMap(({ itineraries }) => itineraries)),
    );

    const routes: RouteResponseDto[] = [];
    for (const { search, itineraries } of results) {
      for (const itinerary of itineraries) {
        try {
          routes.push(toRoute(itinerary, lookup, search.directMode));
        } catch (error) {
          if (!(error instanceof UnsupportedItineraryError)) throw error;
          this.logger.warn(`Itinerary left out: ${error.message}`);
        }
      }
    }
    if (lookup.missing.size > 0) {
      this.logger.warn(
        `Not in the database, returned as null: ${[...lookup.missing].join(', ')}`,
      );
    }

    const candidates = routes.filter((route) => usesOnly(route, query.modes));
    const penalties = await this.congestion.annotate(candidates);
    const best = candidates
      .sort(
        compareRoutes(
          query.timePreference,
          (route) => penalties.get(route) ?? 0,
        ),
      )
      // Goes before that order, which still breaks the ties (stable sort)
      .sort(comparePreference(query.routingPreference))
      .slice(0, query.limit);
    await this.addReliability(best);
    if (query.targetArrival) {
      // After addReliability: it needs the usual delays
      const targetArrival = new Date(query.targetArrival);
      for (const route of best) {
        route.arrivalEstimate = arrivalEstimateOf(
          route.stretches,
          targetArrival,
        );
      }
    }
    return { routes: best };
  }

  /**
   * Adds what the past departures and the active incidents say: the usual
   * delay of the lines without realtime and the reliability of each route.
   */
  private async addReliability(routes: RouteResponseDto[]): Promise<void> {
    const transit = routes
      .flatMap(({ stretches }) => stretches)
      .filter(
        (stretch): stretch is TransitStretchResponseDto =>
          stretch.mode === StretchMode.PUBLIC_TRANSPORT,
      );
    if (transit.length === 0) return;

    const calls = transit.flatMap((stretch) =>
      stretch.routeId && stretch.from.stopId
        ? [
            {
              stretch,
              routeId: stretch.routeId,
              stopId: stretch.from.stopId,
              scheduledAt: new Date(stretch.scheduledStartTime),
            },
          ]
        : [],
    );
    const [samples, incidents] = await Promise.all([
      this.predictions.findSamples(calls),
      this.findIncidents(transit),
    ]);

    const delays = new Map<TransitStretchResponseDto, readonly number[]>();
    calls.forEach(({ stretch }, index) => {
      const sample = samples[index];
      if (!sample) return;
      delays.set(stretch, sample.delays);
      // With realtime, startTime already includes the delay
      if (!stretch.realtime) stretch.expectedDelay = toExpectedDelay(sample);
    });
    for (const route of routes) {
      route.reliability = reliabilityOf(
        route.stretches,
        (stretch) => delays.get(stretch) ?? null,
        incidents,
      );
    }
  }

  /** Incidents on the lines and stops of the stretches while they last. */
  private findIncidents(
    transit: TransitStretchResponseDto[],
  ): Promise<RouteIncident[]> {
    const idsOf = (ids: (string | null)[]) => [
      ...new Set(ids.filter((id) => id !== null)),
    ];
    const routeIds = idsOf(transit.map(({ routeId }) => routeId));
    const stopIds = idsOf(
      transit.flatMap(({ from, to }) => [from.stopId, to.stopId]),
    );
    const from = Math.min(...transit.map((s) => Date.parse(s.startTime)));
    const until = Math.max(...transit.map((s) => Date.parse(s.endTime)));

    const active = {
      validation: Not(TIncidentValidation.DISMISSED),
      startsAt: LessThanOrEqual(new Date(until)),
    };
    const places = [
      { routeId: In(routeIds) },
      { routeId: IsNull(), stopId: In(stopIds) },
    ];
    return this.incidentsRepo.find({
      select: {
        incidentId: true,
        routeId: true,
        stopId: true,
        source: true,
        validation: true,
        startsAt: true,
        endsAt: true,
      },
      where: places.flatMap((place) => [
        { ...active, ...place, endsAt: IsNull() },
        { ...active, ...place, endsAt: MoreThanOrEqual(new Date(from)) },
      ]),
    });
  }

  /** One OTP search, with the 503 reworded so it does not name OTP. */
  private async search(
    search: PlanSearch,
  ): Promise<{ search: PlanSearch; itineraries: OtpItinerary[] }> {
    try {
      return {
        search,
        itineraries: await this.otpService.planRoutes(search.request),
      };
    } catch (error) {
      if (error instanceof ServiceUnavailableException) {
        throw new ServiceUnavailableException(PLANNER_UNAVAILABLE);
      }
      throw error;
    }
  }
}
