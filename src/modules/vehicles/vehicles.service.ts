import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Not, Repository } from 'typeorm';
import { groupByAgency } from '../../common/helpers/group-by-agency.helper';
import { Agency } from '../../database/entities/gtfs/agency.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { Trip } from '../../database/entities/gtfs/trip.entity';
import { fromOtpId, toOtpId } from '../otp/otp-id.helper';
import { OtpService } from '../otp/otp.service';
import { ProvidersService } from '../providers/providers.service';
import { VehicleStopStatus } from '../realtime/enums/vehicle-stop-status.enum';
import { VehicleResponseDto } from './dto/vehicle-response.dto';

// OTP has no list of every vehicle: they hang from the patterns of each line
const VEHICLES_QUERY = `
  query Vehicles($feeds: [String]) {
    routes(feeds: $feeds) {
      agency { gtfsId }
      patterns {
        vehiclePositions {
          vehicleId
          label
          lat
          lon
          heading
          speed
          lastUpdated
          stopRelationship { status stop { gtfsId } }
          trip { gtfsId directionId route { gtfsId } }
        }
      }
    }
  }
`;

interface OtpVehicle {
  vehicleId: string | null;
  label: string | null;
  lat: number;
  lon: number;
  heading: number | null;
  speed: number | null;
  lastUpdated: number;
  stopRelationship: {
    status: VehicleStopStatus;
    stop: { gtfsId: string };
  } | null;
  trip: {
    gtfsId: string;
    directionId: string | null;
    route: { gtfsId: string };
  } | null;
}

interface VehiclesQueryResult {
  routes: {
    agency: { gtfsId: string };
    patterns: { vehiclePositions: OtpVehicle[] }[];
  }[];
}

/** The GTFS id inside an OTP id (`fgc:PR1` → `PR1`). */
function sourceIdOf(otpId: string | null | undefined): string | null {
  return otpId ? (fromOtpId(otpId)?.sourceId ?? null) : null;
}

function isString(value: string | null): value is string {
  return value !== null;
}

@Injectable()
export class VehiclesService {
  constructor(
    @InjectRepository(Agency) private readonly agenciesRepo: Repository<Agency>,
    @InjectRepository(Trip) private readonly tripsRepo: Repository<Trip>,
    @InjectRepository(Route) private readonly routesRepo: Repository<Route>,
    @InjectRepository(Stop) private readonly stopsRepo: Repository<Stop>,
    private readonly otpService: OtpService,
    private readonly providersService: ProvidersService,
  ) {}

  /** Live vehicles of every agency loaded in OTP, grouped by agency. */
  async findAll(): Promise<Record<string, VehicleResponseDto[]>> {
    const agencies = await this.agenciesRepo.find({
      where: { otpFeedId: Not(IsNull()) },
    });
    return groupByAgency(await this.fetchVehicles(agencies));
  }

  /** Live vehicles of one agency (404 if it does not exist). */
  async findByAgency(agencyId: string): Promise<VehicleResponseDto[]> {
    const agency = await this.providersService.findOneOrFail(agencyId);
    return this.fetchVehicles([agency]);
  }

  /** One vehicle: 404 if the agency is unknown or the vehicle is not live. */
  async findOne(
    agencyId: string,
    vehicleId: string,
  ): Promise<VehicleResponseDto> {
    const vehicles = await this.findByAgency(agencyId);
    const vehicle = vehicles.find((item) => item.vehicleId === vehicleId);
    if (!vehicle) {
      throw new NotFoundException(`Vehicle ${vehicleId} is not live`);
    }
    return vehicle;
  }

  /** Asks OTP for the vehicles of these agencies and maps OTP ids to ours. */
  private async fetchVehicles(
    agencies: Agency[],
  ): Promise<VehicleResponseDto[]> {
    // OTP agency id (feedId:agency_id) → our agency. A GTFS without
    // agency_id (FGC, TMB) gets the feedId as its id in OTP: `fgc:fgc`
    const agencyByOtpId = new Map<string, Agency>();
    for (const agency of agencies) {
      if (agency.otpFeedId) {
        const sourceId = agency.sourceId ?? agency.otpFeedId;
        agencyByOtpId.set(toOtpId(agency.otpFeedId, sourceId), agency);
      }
    }
    if (agencyByOtpId.size === 0) {
      return [];
    }

    const feeds = [...new Set(agencies.map((agency) => agency.otpFeedId))];
    const data = await this.otpService.graphql<VehiclesQueryResult>(
      VEHICLES_QUERY,
      { feeds },
    );

    const vehicles: VehicleResponseDto[] = [];
    for (const route of data.routes) {
      const agency = agencyByOtpId.get(route.agency.gtfsId);
      if (!agency) {
        continue;
      }
      const otpVehicles = route.patterns.flatMap(
        (pattern) => pattern.vehiclePositions,
      );
      vehicles.push(...(await this.toResponses(agency, otpVehicles)));
    }
    return vehicles;
  }

  /** Turns OTP vehicles into ours */
  private async toResponses(
    agency: Agency,
    otpVehicles: OtpVehicle[],
  ): Promise<VehicleResponseDto[]> {
    if (otpVehicles.length === 0) {
      return [];
    }

    const tripIds = otpVehicles.map((v) => sourceIdOf(v.trip?.gtfsId));
    const routeIds = otpVehicles.map((v) => sourceIdOf(v.trip?.route.gtfsId));
    const stopIds = otpVehicles.map((v) =>
      sourceIdOf(v.stopRelationship?.stop.gtfsId),
    );

    // One query per table: GTFS id → our UUID
    const { agencyId } = agency;
    const [trips, routes, stops] = await Promise.all([
      this.tripsRepo.find({
        select: { tripId: true, sourceId: true },
        where: { agencyId, sourceId: In(tripIds.filter(isString)) },
      }),
      this.routesRepo.find({
        select: { routeId: true, sourceId: true },
        where: { agencyId, sourceId: In(routeIds.filter(isString)) },
      }),
      this.stopsRepo.find({
        select: { locationId: true, sourceId: true },
        where: { agencyId, sourceId: In(stopIds.filter(isString)) },
      }),
    ]);
    const tripUuid = new Map(trips.map((t) => [t.sourceId, t.tripId]));
    const routeUuid = new Map(routes.map((r) => [r.sourceId, r.routeId]));
    const stopUuid = new Map(stops.map((s) => [s.sourceId, s.locationId]));

    return otpVehicles.map((vehicle, i) => {
      const directionId = vehicle.trip?.directionId;
      return {
        vehicleId: sourceIdOf(vehicle.vehicleId) ?? '',
        agencyId,
        label: vehicle.label || null,
        tripId: tripUuid.get(tripIds[i] ?? '') ?? null,
        routeId: routeUuid.get(routeIds[i] ?? '') ?? null,
        // OTP does not give the service date of the trip yet
        journeyId: null,
        directionId: directionId == null ? null : directionId === '1',
        position: { type: 'Point', coordinates: [vehicle.lon, vehicle.lat] },
        bearing: vehicle.heading,
        speed: vehicle.speed,
        currentStopId: stopUuid.get(stopIds[i] ?? '') ?? null,
        currentStatus: vehicle.stopRelationship?.status ?? null,
        updatedAt: new Date(vehicle.lastUpdated * 1000),
      };
    });
  }
}
