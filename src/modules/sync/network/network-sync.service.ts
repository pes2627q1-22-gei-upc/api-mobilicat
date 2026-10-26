import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Point } from 'geojson';
import {
  DataSource,
  type EntityManager,
  IsNull,
  Not,
  Repository,
} from 'typeorm';
import { Agency } from '../../../database/entities/gtfs/agency.entity';
import { Route } from '../../../database/entities/gtfs/route.entity';
import { StopRoute } from '../../../database/entities/gtfs/stop-route.entity';
import { Stop } from '../../../database/entities/gtfs/stop.entity';
import { Location } from '../../../database/entities/location/location.entity';
import { TRoute } from '../../../database/enums';
import type { OtpRoute } from '../../otp/interfaces/otp-route.interface';
import type { OtpStop } from '../../otp/interfaces/otp-stop.interface';
import { fromOtpId } from '../../otp/otp-id.helper';
import { OtpService } from '../../otp/otp.service';

// Rows per INSERT: PostgreSQL takes at most 65 535 parameters per query
const CHUNK_SIZE = 1000;

// Defaults of routes.route_color and routes.route_text_color
const WHITE = 0xffffffff;
const BLACK = 0x000000ff;

/** OTP TransitMode → our route type. Routes of other modes are skipped. */
const ROUTE_TYPE_BY_MODE: Readonly<Record<string, TRoute>> = {
  TRAM: TRoute.TRAM,
  SUBWAY: TRoute.SUBWAY,
  RAIL: TRoute.RAIL,
  BUS: TRoute.BUS,
  COACH: TRoute.BUS,
  FERRY: TRoute.FERRY,
  CABLE_CAR: TRoute.CABLE_TRAM,
  GONDOLA: TRoute.AERIAL_LIFT,
  FUNICULAR: TRoute.FUNICULAR,
  TROLLEYBUS: TRoute.TROLLEYBUS,
  MONORAIL: TRoute.MONORAIL,
};

type RouteData = Pick<
  Route,
  | 'sourceId'
  | 'routeShortName'
  | 'routeLongName'
  | 'routeType'
  | 'routeColor'
  | 'routeTextColor'
  | 'routeDesc'
>;

type StopData = Pick<
  Stop,
  'sourceId' | 'stopCode' | 'stopName' | 'stopDesc' | 'isWheelchairBoarding'
> & { geom: Point };

/** The lines and stops of one agency, keyed by their GTFS ids. */
export interface Network {
  routes: Map<string, RouteData>;
  stops: Map<string, StopData>;
  /** GTFS id of each stop → GTFS ids of the routes that call at it. */
  routesOfStop: Map<string, Set<string>>;
  /** OTP modes with no route type of ours. */
  skippedModes: Set<string>;
}

interface NetworkCounts {
  routes: number;
  stops: number;
}

/** Hex `RRGGBB` → 0xRRGGBBAA (opaque), or the fallback if missing or invalid. */
function toColor(hex: string | null, fallback: number): number {
  return hex && /^[0-9a-f]{6}$/i.test(hex)
    ? parseInt(hex, 16) * 0x100 + 0xff
    : fallback;
}

function toRouteData(route: OtpRoute, sourceId: string): RouteData | null {
  const routeType = ROUTE_TYPE_BY_MODE[route.mode];
  if (!routeType) return null;

  return {
    sourceId,
    // chk_routes_name needs one of the two names
    routeShortName: route.shortName || (route.longName ? null : sourceId),
    routeLongName: route.longName || null,
    routeType,
    routeColor: toColor(route.color, WHITE),
    routeTextColor: toColor(route.textColor, BLACK),
    routeDesc: route.desc || null,
  };
}

function toStopData(stop: OtpStop, sourceId: string): StopData | null {
  if (stop.lat == null || stop.lon == null) return null;

  return {
    sourceId,
    stopCode: stop.code || null,
    stopName: stop.name || null,
    stopDesc: stop.desc || null,
    isWheelchairBoarding:
      stop.wheelchairBoarding === 'POSSIBLE'
        ? true
        : stop.wheelchairBoarding === 'NOT_POSSIBLE'
          ? false
          : null,
    geom: { type: 'Point', coordinates: [stop.lon, stop.lat] },
  };
}

/**
 * Turns the OTP routes of an agency into our rows. A stop shared by several
 * routes appears once; the stops of skipped routes are left out.
 */
export function toNetwork(otpRoutes: OtpRoute[]): Network {
  const network: Network = {
    routes: new Map(),
    stops: new Map(),
    routesOfStop: new Map(),
    skippedModes: new Set(),
  };

  for (const otpRoute of otpRoutes) {
    const routeSourceId = fromOtpId(otpRoute.gtfsId)?.sourceId;
    if (!routeSourceId) continue;
    const route = toRouteData(otpRoute, routeSourceId);
    if (!route) {
      network.skippedModes.add(otpRoute.mode);
      continue;
    }
    network.routes.set(routeSourceId, route);

    for (const otpStop of otpRoute.stops) {
      const stopSourceId = fromOtpId(otpStop.gtfsId)?.sourceId;
      if (!stopSourceId) continue;
      if (!network.stops.has(stopSourceId)) {
        const stop = toStopData(otpStop, stopSourceId);
        if (!stop) continue;
        network.stops.set(stopSourceId, stop);
      }
      let routes = network.routesOfStop.get(stopSourceId);
      if (!routes) {
        routes = new Set();
        network.routesOfStop.set(stopSourceId, routes);
      }
      routes.add(routeSourceId);
    }
  }
  return network;
}

function chunks<T>(items: T[]): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    result.push(items.slice(i, i + CHUNK_SIZE));
  }
  return result;
}

/**
 * Copies the lines and stops of every OTP agency to `routes`, `stops` (with
 * their `locations`) and `stop_routes`, so /stops and /lines read them from
 * the database. SyncService runs it after the agencies sync.
 */
@Injectable()
export class NetworkSyncService {
  private readonly logger = new Logger(NetworkSyncService.name);
  private running = false;

  constructor(
    private readonly otp: OtpService,
    private readonly dataSource: DataSource,
    @InjectRepository(Agency) private readonly agenciesRepo: Repository<Agency>,
    @InjectRepository(Stop) private readonly stopsRepo: Repository<Stop>,
  ) {}

  async isEmpty(): Promise<boolean> {
    return (await this.stopsRepo.count()) === 0;
  }

  /**
   * Asks OTP for the network of each agency in turn (small queries) and
   * writes each one in its own transaction. An OTP error ends the run; a
   * database error only skips that agency. Never throws.
   */
  async sync(): Promise<void> {
    if (this.running) {
      this.logger.warn('Network sync already running, skipping');
      return;
    }
    this.running = true;

    try {
      const agencies = await this.agenciesRepo.find({
        select: { agencyId: true, sourceId: true },
        where: { otpFeedId: Not(IsNull()) },
        order: { agencyName: 'ASC' },
      });
      const total: NetworkCounts = { routes: 0, stops: 0 };

      for (const { agencyId, sourceId } of agencies) {
        if (!sourceId) continue;
        const otpRoutes = await this.otp.getAgencyRoutes(sourceId);
        if (otpRoutes.length === 0) continue;

        try {
          const counts = await this.syncAgency(agencyId, sourceId, otpRoutes);
          total.routes += counts.routes;
          total.stops += counts.stops;
        } catch (error) {
          this.logger.error(
            `Network sync of agency ${sourceId} failed`,
            error instanceof Error ? error.stack : String(error),
          );
        }
      }

      this.logger.log(
        `Synced ${total.routes} routes and ${total.stops} stops of ` +
          `${agencies.length} agencies from OTP`,
      );
    } catch (error) {
      this.logger.error(
        'Network sync failed',
        error instanceof Error ? error.stack : String(error),
      );
    } finally {
      this.running = false;
    }
  }

  private async syncAgency(
    agencyId: string,
    agencySourceId: string,
    otpRoutes: OtpRoute[],
  ): Promise<NetworkCounts> {
    const network = toNetwork(otpRoutes);
    if (network.skippedModes.size > 0) {
      this.logger.warn(
        `Agency ${agencySourceId}: skipped routes of modes ` +
          [...network.skippedModes].join(', '),
      );
    }

    const stale = await this.dataSource.transaction((manager) =>
      this.writeNetwork(manager, agencyId, network),
    );
    if (stale.routes > 0 || stale.stops > 0) {
      this.logger.warn(
        `Agency ${agencySourceId}: ${stale.routes} routes and ${stale.stops} ` +
          'stops no longer in OTP (kept)',
      );
    }
    return { routes: network.routes.size, stops: network.stops.size };
  }

  /**
   * Upserts the routes and stops of the agency and replaces its stop_routes.
   * Rows missing from OTP are kept (deleting a stop cascades to its chat
   * messages and transfers); returns how many there are.
   */
  private async writeNetwork(
    manager: EntityManager,
    agencyId: string,
    network: Network,
  ): Promise<NetworkCounts> {
    // A stop keeps its location_id across runs; new ones get a fresh one
    const existingStops = await manager.find(Stop, {
      select: { locationId: true, sourceId: true },
      where: { agencyId },
    });
    const locationIdOf = new Map(
      existingStops.map((stop) => [stop.sourceId, stop.locationId]),
    );
    const stops = [...network.stops.values()].map((stop) => ({
      ...stop,
      locationId: locationIdOf.get(stop.sourceId) ?? randomUUID(),
    }));

    for (const chunk of chunks(stops)) {
      await manager.upsert(
        Location,
        chunk.map(({ locationId, geom }) => ({ locationId, geom })),
        { conflictPaths: ['locationId'], skipUpdateIfNoValuesChanged: true },
      );
      await manager.upsert(
        Stop,
        chunk.map(({ geom: _geom, ...stop }) => ({ ...stop, agencyId })),
        {
          conflictPaths: ['agencyId', 'sourceId'],
          skipUpdateIfNoValuesChanged: true,
        },
      );
    }

    for (const chunk of chunks([...network.routes.values()])) {
      await manager.upsert(
        Route,
        chunk.map((route) => ({ ...route, agencyId })),
        {
          conflictPaths: ['agencyId', 'sourceId'],
          skipUpdateIfNoValuesChanged: true,
        },
      );
    }
    const savedRoutes = await manager.find(Route, {
      select: { routeId: true, sourceId: true },
      where: { agencyId },
    });
    const routeIdOf = new Map(
      savedRoutes.map((route) => [route.sourceId, route.routeId]),
    );

    await manager.query(
      'DELETE FROM "stop_routes" WHERE "stop_id" IN ' +
        '(SELECT "location_id" FROM "stops" WHERE "agency_id" = $1)',
      [agencyId],
    );
    const links: Pick<StopRoute, 'stopId' | 'routeId'>[] = [];
    for (const stop of stops) {
      for (const routeSourceId of network.routesOfStop.get(stop.sourceId) ??
        []) {
        const routeId = routeIdOf.get(routeSourceId);
        if (routeId) links.push({ stopId: stop.locationId, routeId });
      }
    }
    for (const chunk of chunks(links)) {
      await manager.insert(StopRoute, chunk);
    }

    return {
      routes: savedRoutes.filter((route) => !network.routes.has(route.sourceId))
        .length,
      stops: existingStops.filter((stop) => !network.stops.has(stop.sourceId))
        .length,
    };
  }
}
