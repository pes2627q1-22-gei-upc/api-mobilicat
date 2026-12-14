import { HttpService } from '@nestjs/axios';
import { isAxiosError } from 'axios';
import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { firstValueFrom } from 'rxjs';
import type { OtpAgency } from './interfaces/otp-agency.interface';
import type {
  OtpItinerary,
  OtpPlanRequest,
  PlanConnectionQueryResult,
} from './interfaces/otp-plan.interface';
import type {
  OtpRentalStation,
  OtpRentalStationStatus,
} from './interfaces/otp-rental-station.interface';
import type { OtpRoute } from './interfaces/otp-route.interface';
import { AGENCIES_QUERY } from './queries/agencies.query';
import { AGENCY_ROUTES_QUERY } from './queries/agency-routes.query';
import { PLAN_CONNECTION_QUERY } from './queries/plan-connection.query';
import {
  RENTAL_STATION_STATUSES_QUERY,
  RENTAL_STATIONS_QUERY,
} from './queries/rental-stations.query';

export const OTP_GRAPHQL_PATH = '/otp/gtfs/v1';
/** Needs the ActuatorAPI feature enabled in otp-config.json. */
export const OTP_HEALTH_PATH = '/otp/actuators/health';

interface GraphQlResponse<T> {
  data?: T | null;
  errors?: { message: string }[];
}

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(private readonly http: HttpService) {}

  /**
   * Runs a query against the GTFS GraphQL API. Throws a 503 if OTP is not
   * reachable or returns no data (the details are only logged); partial
   * errors (e.g. a feed without feed_info) are only logged.
   */
  async graphql<T>(
    query: string,
    variables?: Record<string, unknown>,
  ): Promise<T> {
    let body: GraphQlResponse<T>;
    try {
      ({ data: body } = await firstValueFrom(
        this.http.post<GraphQlResponse<T>>(OTP_GRAPHQL_PATH, {
          query,
          variables,
        }),
      ));
    } catch (error) {
      // Connection refused, timeout or a non-2xx status
      this.logger.error(`OpenTripPlanner is not reachable: ${String(error)}`);
      throw new ServiceUnavailableException('OpenTripPlanner is not reachable');
    }
    const messages = body.errors?.map((error) => error.message) ?? [];

    if (body.data == null) {
      this.logger.error(
        `OTP GraphQL query failed: ${messages.join('; ') || 'no data'}`,
      );
      throw new ServiceUnavailableException('OpenTripPlanner query failed');
    }
    if (messages.length > 0) {
      this.logger.warn(`OTP GraphQL partial errors: ${messages.join('; ')}`);
    }
    return body.data;
  }

  /**
   * Resolves if OTP is ready to serve: its graph is loaded and every real-time
   * updater is primed. Otherwise OTP answers 404 with the updaters it is still
   * waiting for, which becomes the error message.
   */
  async checkHealth(signal?: AbortSignal): Promise<void> {
    try {
      await firstValueFrom(
        this.http.get(OTP_HEALTH_PATH, { responseType: 'text', signal }),
      );
    } catch (error) {
      if (isAxiosError<string>(error) && error.response) {
        const reason = error.response.data?.trim() || error.message;
        throw new Error(
          `OTP is not ready (HTTP ${error.response.status}): ${reason}`,
        );
      }
      throw error;
    }
  }

  /** Every agency of every feed loaded in OTP. */
  async getAgencies(): Promise<OtpAgency[]> {
    const { agencies } = await this.graphql<{ agencies: OtpAgency[] }>(
      AGENCIES_QUERY,
    );
    return agencies;
  }

  /**
   * The routes of an agency with the stops they call at, or an empty list
   * if OTP does not know the agency.
   */
  async getAgencyRoutes(agencyGtfsId: string): Promise<OtpRoute[]> {
    const { agency } = await this.graphql<{
      agency: { routes: OtpRoute[] | null } | null;
    }>(AGENCY_ROUTES_QUERY, { id: agencyGtfsId });
    return agency?.routes ?? [];
  }

  /**
   * Every vehicle rental (bike sharing) station of every GBFS network loaded
   * in OTP, with its fixed data.
   */
  async getRentalStations(): Promise<OtpRentalStation[]> {
    const { vehicleRentalStations } = await this.graphql<{
      vehicleRentalStations: OtpRentalStation[] | null;
    }>(RENTAL_STATIONS_QUERY);
    return vehicleRentalStations ?? [];
  }

  /**
   * Live status of the given rental stations (OTP ids, `bicing:1`), or of
   * every station when `ids` is omitted. Unknown ids are left out.
   */
  async getRentalStationStatuses(
    ids?: string[],
  ): Promise<OtpRentalStationStatus[]> {
    const { vehicleRentalStations } = await this.graphql<{
      vehicleRentalStations: (OtpRentalStationStatus | null)[] | null;
    }>(RENTAL_STATION_STATUSES_QUERY, { ids: ids ?? null });
    return (vehicleRentalStations ?? []).filter(
      (station): station is OtpRentalStationStatus => station !== null,
    );
  }

  /**
   * Itineraries from `origin` to `destination`, in OTP's order. Empty when
   * OTP finds none (also outside the map, which OTP reports as a routing
   * error, not as a GraphQL error).
   */
  async planRoutes(request: OtpPlanRequest): Promise<OtpItinerary[]> {
    const { planConnection } = await this.graphql<PlanConnectionQueryResult>(
      PLAN_CONNECTION_QUERY,
      {
        origin: { location: { coordinate: toCoordinate(request.origin) } },
        destination: {
          location: { coordinate: toCoordinate(request.destination) },
        },
        dateTime: request.dateTime,
        modes: request.modes,
        preferences: request.preferences,
        first: request.first,
      },
    );
    if (!planConnection) {
      // Only happens with a GraphQL error, already logged as partial
      throw new ServiceUnavailableException('OpenTripPlanner query failed');
    }
    return (planConnection.edges ?? []).flatMap((edge) =>
      edge ? [edge.node] : [],
    );
  }
}

function toCoordinate({ lat, lon }: { lat: number; lon: number }) {
  return { latitude: lat, longitude: lon };
}
