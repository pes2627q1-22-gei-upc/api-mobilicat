import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Not, Repository } from 'typeorm';
import { groupByAgency } from '../../common/helpers/group-by-agency.helper';
import { encodeJourneyId } from '../../common/helpers/journey-id.helper';
import { serviceDatesAt } from '../../common/helpers/service-time.helper';
import { Agency } from '../../database/entities/gtfs/agency.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { fromOtpId } from '../otp/otp-id.helper';
import { OtpService } from '../otp/otp.service';
import { ProvidersService } from '../providers/providers.service';
import { VehicleStopStatus } from '../realtime/enums/vehicle-stop-status.enum';
import { VehicleResponseDto } from './dto/vehicle-response.dto';
import { TramVehiclesService } from './tram-vehicles.service';

// OTP has no list of every vehicle: they hang from the patterns of each line.
// Nor does it give the service date of the trip of a vehicle: the trip is
// asked for on each date it can be running on (see serviceDateOf)
const VEHICLES_QUERY = `
  query Vehicles(
    $feeds: [String]
    $yesterday: LocalDate!
    $today: LocalDate!
  ) {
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
          trip {
            gtfsId
            directionId
            route { gtfsId }
            yesterday: onServiceDate(date: $yesterday) { ...TripRun }
            today: onServiceDate(date: $today) { ...TripRun }
          }
        }
      }
    }
  }

  fragment TripRun on TripOnServiceDate {
    serviceDate
    start { schedule { time { ... on ArrivalDepartureTime { departure } } } }
    end { schedule { time { ... on ArrivalDepartureTime { arrival } } } }
  }
`;

/** A trip on one service date, from its first stop to its last one. */
interface OtpTripRun {
  /** YYYY-MM-DD */
  serviceDate: string;
  /** Scheduled departure from the first stop, ISO 8601. */
  start: { schedule: { time: { departure?: string } | null } | null };
  /** Scheduled arrival at the last stop, ISO 8601. */
  end: { schedule: { time: { arrival?: string } | null } | null };
}

interface OtpVehicleTrip {
  gtfsId: string;
  directionId: string | null;
  route: { gtfsId: string };
  /** Null when the trip does not run that day. */
  yesterday: OtpTripRun | null;
  today: OtpTripRun | null;
}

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
  trip: OtpVehicleTrip | null;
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

/** Ms from `now` to the run: 0 while it runs, Infinity without its times. */
function distanceToRun(run: OtpTripRun, now: number): number {
  const start = Date.parse(run.start.schedule?.time?.departure ?? '');
  const end = Date.parse(run.end.schedule?.time?.arrival ?? '');
  const distance = Math.max(start - now, now - end, 0);
  return Number.isNaN(distance) ? Infinity : distance;
}

/**
 * Service date of the run that the vehicle is on. A trip past midnight can
 * still be running from the day before: the run closest to now wins.
 */
function serviceDateOf(trip: OtpVehicleTrip, now: number): string | null {
  let closest: OtpTripRun | null = null;
  for (const run of [trip.today, trip.yesterday]) {
    if (
      run &&
      (!closest || distanceToRun(run, now) < distanceToRun(closest, now))
    ) {
      closest = run;
    }
  }
  return closest?.serviceDate ?? null;
}

@Injectable()
export class VehiclesService {
  constructor(
    @InjectRepository(Agency) private readonly agenciesRepo: Repository<Agency>,
    @InjectRepository(Route) private readonly routesRepo: Repository<Route>,
    @InjectRepository(Stop) private readonly stopsRepo: Repository<Stop>,
    private readonly otpService: OtpService,
    private readonly providersService: ProvidersService,
    private readonly tramVehicles: TramVehiclesService,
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
    // OTP agency id (feedId:agency_id) → our agency. The agencies sync
    // stores that id as the sourceId
    const agencyByOtpId = new Map<string, Agency>();
    for (const agency of agencies) {
      if (agency.otpFeedId && agency.sourceId) {
        agencyByOtpId.set(agency.sourceId, agency);
      }
    }
    if (agencyByOtpId.size === 0) {
      return [];
    }

    const feeds = [...new Set(agencies.map((agency) => agency.otpFeedId))];
    // OTP reads the dates in its time zone, which is that of its agencies
    const now = new Date();
    const [yesterday, today] = serviceDatesAt(now, agencies[0].agencyTimezone);
    const data = await this.otpService.graphql<VehiclesQueryResult>(
      VEHICLES_QUERY,
      { feeds, yesterday, today },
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
      vehicles.push(
        ...(await this.toResponses(agency, otpVehicles, now.getTime())),
      );
    }
    for (const agency of agencyByOtpId.values()) {
      vehicles.push(...(await this.tramVehicles.findByAgency(agency, now)));
    }
    return vehicles;
  }

  /** Turns OTP vehicles into ours */
  private async toResponses(
    agency: Agency,
    otpVehicles: OtpVehicle[],
    now: number,
  ): Promise<VehicleResponseDto[]> {
    if (otpVehicles.length === 0) {
      return [];
    }

    const routeIds = otpVehicles.map((v) => sourceIdOf(v.trip?.route.gtfsId));
    const stopIds = otpVehicles.map((v) =>
      sourceIdOf(v.stopRelationship?.stop.gtfsId),
    );

    // One query per table: GTFS id → our UUID. trips are not synced from
    // OTP, so a trip keeps its GTFS id
    const { agencyId } = agency;
    const [routes, stops] = await Promise.all([
      this.routesRepo.find({
        select: { routeId: true, sourceId: true },
        where: { agencyId, sourceId: In(routeIds.filter(isString)) },
      }),
      this.stopsRepo.find({
        select: { stopId: true, sourceId: true },
        where: { agencyId, sourceId: In(stopIds.filter(isString)) },
      }),
    ]);
    const routeUuid = new Map(routes.map((r) => [r.sourceId, r.routeId]));
    const stopUuid = new Map(stops.map((s) => [s.sourceId, s.stopId]));

    return otpVehicles.map((vehicle, i) => {
      const { trip } = vehicle;
      const tripSourceId = sourceIdOf(trip?.gtfsId);
      const serviceDate = trip ? serviceDateOf(trip, now) : null;
      const directionId = trip?.directionId;
      return {
        vehicleId: sourceIdOf(vehicle.vehicleId) ?? '',
        agencyId,
        label: vehicle.label || null,
        tripId: null,
        tripSourceId,
        routeId: routeUuid.get(routeIds[i] ?? '') ?? null,
        journeyId:
          tripSourceId && serviceDate
            ? encodeJourneyId(tripSourceId, serviceDate)
            : null,
        directionId: directionId == null ? null : directionId === '1',
        position: { type: 'Point', coordinates: [vehicle.lon, vehicle.lat] },
        bearing: vehicle.heading,
        speed: vehicle.speed,
        currentStopId: stopUuid.get(stopIds[i] ?? '') ?? null,
        currentStatus: vehicle.stopRelationship?.status ?? null,
        estimated: false,
        updatedAt: new Date(vehicle.lastUpdated * 1000),
      };
    });
  }
}
