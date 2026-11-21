import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { DockingStation } from '../../database/entities/gbfs/docking-station.entity';
import { Agency } from '../../database/entities/gtfs/agency.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { Trip } from '../../database/entities/gtfs/trip.entity';
import { fromOtpId, toOtpId } from '../otp/otp-id.helper';
import {
  OtpIdLookup,
  type OtpIds,
  type StopRef,
  tripKey,
} from './helpers/otp-id-lookup';

/** OTP ids grouped by feed: `{ tmb: ['1.213', ...] }`. */
function byFeed(otpIds: Iterable<string>): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  for (const otpId of otpIds) {
    const parts = fromOtpId(otpId);
    if (!parts) continue;
    const group = groups.get(parts.feedId) ?? [];
    group.push(parts.sourceId);
    groups.set(parts.feedId, group);
  }
  return groups;
}

/** Where clauses for TypeORM: one per feed, OR-ed. */
function whereByFeed(otpIds: Iterable<string>) {
  return [...byFeed(otpIds)].map(([otpFeedId, sourceIds]) => ({
    agency: { otpFeedId },
    sourceId: In(sourceIds),
  }));
}

/**
 * Turns the OTP ids of a plan into our UUIDs, with one query per kind of
 * row (agencies, routes, stops, docking stations, trips).
 */
@Injectable()
export class RouteIdsService {
  constructor(
    @InjectRepository(Agency) private readonly agenciesRepo: Repository<Agency>,
    @InjectRepository(Route) private readonly routesRepo: Repository<Route>,
    @InjectRepository(Stop) private readonly stopsRepo: Repository<Stop>,
    @InjectRepository(Trip) private readonly tripsRepo: Repository<Trip>,
    @InjectRepository(DockingStation)
    private readonly stationsRepo: Repository<DockingStation>,
  ) {}

  async resolve(ids: OtpIds): Promise<OtpIdLookup> {
    const [agencies, routes, stops, stations] = await Promise.all([
      this.agencies(ids.agencies),
      this.routes(ids.routes),
      this.stops(ids.stops),
      this.stations(ids.stations),
    ]);
    const trips = await this.trips(ids.trips, agencies);
    return new OtpIdLookup({ agencies, routes, stops, stations, trips });
  }

  /** agencies.source_id is the OTP agency id itself. */
  private async agencies(otpIds: Set<string>): Promise<Map<string, string>> {
    if (otpIds.size === 0) return new Map();
    const rows = await this.agenciesRepo.find({
      select: { agencyId: true, sourceId: true },
      where: { sourceId: In([...otpIds]) },
    });
    return new Map(rows.map((row) => [row.sourceId!, row.agencyId]));
  }

  private async routes(otpIds: Set<string>): Promise<Map<string, string>> {
    const where = whereByFeed(otpIds);
    if (where.length === 0) return new Map();
    const rows = await this.routesRepo.find({
      select: { routeId: true, sourceId: true, agency: { otpFeedId: true } },
      relations: { agency: true },
      where,
    });
    return new Map(
      rows.map((row) => [
        toOtpId(row.agency.otpFeedId!, row.sourceId),
        row.routeId,
      ]),
    );
  }

  private async stops(otpIds: Set<string>): Promise<Map<string, StopRef[]>> {
    const where = whereByFeed(otpIds);
    if (where.length === 0) return new Map();
    const rows = await this.stopsRepo.find({
      select: {
        locationId: true,
        agencyId: true,
        sourceId: true,
        agency: { otpFeedId: true },
      },
      relations: { agency: true },
      where,
    });
    const stops = new Map<string, StopRef[]>();
    for (const row of rows) {
      const otpId = toOtpId(row.agency.otpFeedId!, row.sourceId);
      const refs = stops.get(otpId) ?? [];
      refs.push({ stopId: row.locationId, agencyId: row.agencyId });
      stops.set(otpId, refs);
    }
    return stops;
  }

  /** The feed of a bike sharing agency is its GBFS network id. */
  private async stations(otpIds: Set<string>): Promise<Map<string, string>> {
    const where = whereByFeed(otpIds);
    if (where.length === 0) return new Map();
    const rows = await this.stationsRepo.find({
      select: {
        locationId: true,
        sourceId: true,
        agency: { otpFeedId: true },
      },
      relations: { agency: true },
      where,
    });
    return new Map(
      rows.map((row) => [
        toOtpId(row.agency.otpFeedId!, row.sourceId),
        row.locationId,
      ]),
    );
  }

  private async trips(
    otpTrips: OtpIds['trips'],
    agencies: Map<string, string>,
  ): Promise<Map<string, string>> {
    const sourceIdsByAgency = new Map<string, Set<string>>();
    for (const { agency, trip } of otpTrips) {
      const agencyId = agencies.get(agency);
      const sourceId = fromOtpId(trip)?.sourceId;
      if (!agencyId || !sourceId) continue;
      const sourceIds = sourceIdsByAgency.get(agencyId) ?? new Set();
      sourceIds.add(sourceId);
      sourceIdsByAgency.set(agencyId, sourceIds);
    }
    if (sourceIdsByAgency.size === 0) return new Map();
    const rows = await this.tripsRepo.find({
      select: { tripId: true, agencyId: true, sourceId: true },
      where: [...sourceIdsByAgency].map(([agencyId, sourceIds]) => ({
        agencyId,
        sourceId: In([...sourceIds]),
      })),
    });
    return new Map(
      rows.map((row) => [tripKey(row.agencyId, row.sourceId), row.tripId]),
    );
  }
}
