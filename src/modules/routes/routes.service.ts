import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { OtpItinerary } from '../otp/interfaces/otp-plan.interface';
import { OtpService } from '../otp/otp.service';
import { RoutesQueryDto } from './dto/routes-query.dto';
import type { RouteResponseDto } from './dto/route-response.dto';
import { RoutesResponseDto } from './dto/routes-response.dto';
import { toRoute, UnsupportedItineraryError } from './helpers/itinerary.mapper';
import { collectOtpIds } from './helpers/otp-id-lookup';
import {
  buildPlanSearches,
  type PlanSearch,
} from './helpers/plan-requests.helper';
import { compareRoutes, usesOnly } from './helpers/route-order.helper';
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

    return {
      routes: candidates
        .sort(
          compareRoutes(
            query.timePreference,
            (route) => penalties.get(route) ?? 0,
          ),
        )
        .slice(0, query.limit),
    };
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
