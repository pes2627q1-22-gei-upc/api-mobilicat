import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, type EntityManager, Repository } from 'typeorm';
import { DockingStation } from '../../../database/entities/gbfs/docking-station.entity';
import { Agency } from '../../../database/entities/gtfs/agency.entity';
import { Location } from '../../../database/entities/location/location.entity';
import { TAgencyType } from '../../../database/enums';
import type { OtpRentalStation } from '../../otp/interfaces/otp-rental-station.interface';
import { fromOtpId } from '../../otp/otp-id.helper';
import { OtpService } from '../../otp/otp.service';
import { BIKE_NETWORK_TIMEZONE, BIKE_NETWORKS } from './bike-networks';

// Rows per INSERT: PostgreSQL takes at most 65 535 parameters per query
const CHUNK_SIZE = 1000;

/** A rental network of OTP with its stations, keyed by GBFS station_id. */
export interface BikeNetwork {
  networkId: string;
  url: string | null;
  stations: Map<string, OtpRentalStation>;
}

/** Groups the OTP rental stations by network; skips malformed ids. */
export function toBikeNetworks(stations: OtpRentalStation[]): BikeNetwork[] {
  const networks = new Map<string, BikeNetwork>();
  for (const station of stations) {
    const sourceId = fromOtpId(station.stationId)?.sourceId;
    if (!sourceId || station.lat == null || station.lon == null) continue;

    const { networkId, url } = station.rentalNetwork;
    let network = networks.get(networkId);
    if (!network) {
      network = { networkId, url, stations: new Map() };
      networks.set(networkId, network);
    }
    network.stations.set(sourceId, station);
  }
  return [...networks.values()];
}

function chunks<T>(items: T[]): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    result.push(items.slice(i, i + CHUNK_SIZE));
  }
  return result;
}

/**
 * Copies the bike sharing networks of OTP (its GBFS updaters) to `agencies`
 * (agencyType BIKE_SHARING) and their stations to `docking_stations` (with
 * their `locations`), so /stations, /providers and the favourites read them
 * from the database. The live status is not stored: /stations asks OTP.
 */
@Injectable()
export class BikeSharingSyncService {
  private readonly logger = new Logger(BikeSharingSyncService.name);
  private running = false;

  constructor(
    private readonly otp: OtpService,
    private readonly dataSource: DataSource,
    @InjectRepository(DockingStation)
    private readonly stationsRepo: Repository<DockingStation>,
  ) {}

  async isEmpty(): Promise<boolean> {
    return (await this.stationsRepo.count()) === 0;
  }

  /**
   * One transaction per network. Stations missing from OTP are kept and
   * reported (deleting one cascades to favourites). An OTP error ends the
   * run, a database error only skips that network. Never throws.
   */
  async sync(): Promise<void> {
    if (this.running) {
      this.logger.warn('Bike sharing sync already running, skipping');
      return;
    }
    this.running = true;

    try {
      const networks = toBikeNetworks(await this.otp.getRentalStations());
      if (networks.length === 0) {
        this.logger.warn('OTP returned no rental stations, keeping ours');
        return;
      }

      let total = 0;
      for (const network of networks) {
        try {
          const stale = await this.dataSource.transaction((manager) =>
            this.writeNetwork(manager, network),
          );
          total += network.stations.size;
          if (stale > 0) {
            this.logger.warn(
              `Network ${network.networkId}: ${stale} stations no longer ` +
                'in OTP (kept)',
            );
          }
        } catch (error) {
          this.logger.error(
            `Bike sharing sync of network ${network.networkId} failed`,
            error instanceof Error ? error.stack : String(error),
          );
        }
      }

      this.logger.log(
        `Synced ${total} docking stations of ${networks.length} bike ` +
          'sharing networks from OTP',
      );
    } catch (error) {
      this.logger.error(
        'Bike sharing sync failed',
        error instanceof Error ? error.stack : String(error),
      );
    } finally {
      this.running = false;
    }
  }

  /**
   * Upserts the agency of the network and its stations; returns how many
   * stations of ours OTP no longer has.
   */
  private async writeNetwork(
    manager: EntityManager,
    network: BikeNetwork,
  ): Promise<number> {
    // Two instances syncing at once would both see a new station as missing
    // and give it different location_ids; the second upsert would then move
    // the station to its own id, orphaning the first location. The lock makes
    // the second sync wait and read the first one's rows. Released on commit.
    await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      `bike-sharing-sync:${network.networkId}`,
    ]);

    const info = BIKE_NETWORKS[network.networkId];
    await manager.upsert(
      Agency,
      {
        sourceId: network.networkId,
        otpFeedId: network.networkId,
        agencyType: TAgencyType.BIKE_SHARING,
        agencyName: info?.name ?? network.networkId,
        agencyUrl: info?.url ?? network.url ?? '',
        agencyTimezone: BIKE_NETWORK_TIMEZONE,
        agencyPhone: info?.phone ?? null,
        agencyEmail: info?.email ?? null,
      },
      { conflictPaths: ['sourceId'], skipUpdateIfNoValuesChanged: true },
    );
    const { agencyId } = await manager.findOneOrFail(Agency, {
      select: { agencyId: true },
      where: { sourceId: network.networkId },
    });

    // A station keeps its location_id across runs; new ones get a fresh one
    const existing = await manager.find(DockingStation, {
      select: { locationId: true, sourceId: true },
      where: { agencyId },
    });
    const locationIdOf = new Map(
      existing.map((station) => [station.sourceId, station.locationId]),
    );
    const stations = [...network.stations].map(([sourceId, station]) => ({
      locationId: locationIdOf.get(sourceId) ?? randomUUID(),
      sourceId,
      station,
    }));

    for (const chunk of chunks(stations)) {
      await manager.upsert(
        Location,
        chunk.map(({ locationId, station }) => ({
          locationId,
          geom: { type: 'Point', coordinates: [station.lon, station.lat] },
        })),
        { conflictPaths: ['locationId'], skipUpdateIfNoValuesChanged: true },
      );
      await manager.upsert(
        DockingStation,
        chunk.map(({ locationId, sourceId, station }) => ({
          locationId,
          agencyId,
          sourceId,
          // Bicing pads some names with spaces
          name: station.name.trim(),
          // chk_docking_stations_capacity_nonneg
          capacity:
            station.capacity != null && station.capacity >= 0
              ? station.capacity
              : null,
        })),
        {
          conflictPaths: ['agencyId', 'sourceId'],
          skipUpdateIfNoValuesChanged: true,
        },
      );
    }

    return existing.filter((station) => !network.stations.has(station.sourceId))
      .length;
  }
}
