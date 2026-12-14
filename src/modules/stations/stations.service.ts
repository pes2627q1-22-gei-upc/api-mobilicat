import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NearbyQueryDto } from '../../common/dto/nearby-query.dto';
import { groupByAgency } from '../../common/helpers/group-by-agency.helper';
import { DockingStation } from '../../database/entities/gbfs/docking-station.entity';
import { Agency } from '../../database/entities/gtfs/agency.entity';
import { TAgencyType, TStatus } from '../../database/enums';
import type {
  OtpRentalStationStatus,
  OtpRentalTypeCount,
  OtpRentalUris,
} from '../otp/interfaces/otp-rental-station.interface';
import { toOtpId } from '../otp/otp-id.helper';
import { OtpService } from '../otp/otp.service';
import { ProvidersService } from '../providers/providers.service';
import { StationResponseDto } from './dto/station-response.dto';
import { StationStatusResponseDto } from './dto/station-status-response.dto';

const POINT = 'ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography';

/**
 * Counts keyed by vehicle type, e.g. `{ BICYCLE_HUMAN: 5 }`. OTP can repeat a
 * type (Bicing has several models per type): the vehicles of each
 * repetition add up, the docks are shared.
 */
function countsByType(
  byType: OtpRentalTypeCount[],
  repeated: 'sum' | 'first',
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const { count, vehicleType } of byType) {
    const key = `${vehicleType.formFactor}_${vehicleType.propulsionType}`;
    if (repeated === 'sum') {
      counts[key] = (counts[key] ?? 0) + count;
    } else {
      counts[key] ??= count;
    }
  }
  return counts;
}

/**
 * Live status of a station from OTP, in our format. Null without live data:
 * when the station is not realtime OTP makes its counts up (half the
 * capacity each), and the counts are nullable in its schema (one bad station
 * must not fail the whole list). A missing flag counts as false.
 */
export function toStatus(
  station: OtpRentalStationStatus,
): StationStatusResponseDto | null {
  const { availableVehicles: vehicles, availableSpaces: spaces } = station;
  if (station.realtime !== true || !vehicles || !spaces) return null;

  const operative = station.operative === true;
  return {
    numBikesAvailable: vehicles.total,
    numBikesDisabled: null,
    numDocksAvailable: spaces.total,
    numDocksDisabled: null,
    vehicleTypesAvailable: countsByType(vehicles.byType, 'sum'),
    vehicleDocksAvailable: countsByType(spaces.byType, 'first'),
    status: operative ? TStatus.IN_SERVICE : TStatus.STOPPED,
    isInstalled: operative,
    isRenting: station.allowPickup === true,
    isReturning: station.allowDropoff === true,
  };
}

/** The app links of a station, or null when the feed gives none (Bicing). */
function toRentalUris(
  uris: OtpRentalUris | null | undefined,
): OtpRentalUris | null {
  if (!uris || (!uris.android && !uris.ios && !uris.web)) return null;
  return { android: uris.android, ios: uris.ios, web: uris.web };
}

/** A station loaded with its location and agency. */
type LoadedStation = DockingStation & { location: object; agency: Agency };

@Injectable()
export class StationsService {
  private readonly logger = new Logger(StationsService.name);

  constructor(
    @InjectRepository(DockingStation)
    private readonly stationsRepo: Repository<DockingStation>,
    private readonly providersService: ProvidersService,
    private readonly otpService: OtpService,
  ) {}

  /**
   * Docking stations of every bike sharing agency, grouped by agency. With
   * lat and lon, only those within the radius, nearest first.
   */
  async findAll(
    query: NearbyQueryDto,
  ): Promise<Record<string, StationResponseDto[]>> {
    return groupByAgency(await this.findStations(query));
  }

  /** Stations of one agency (404 if it does not exist), same filter. */
  async findByAgency(
    agencyId: string,
    query: NearbyQueryDto,
  ): Promise<StationResponseDto[]> {
    await this.providersService.findOneOrFail(agencyId);
    return this.findStations(query, agencyId);
  }

  /** One station with its live status (404 if it does not exist). */
  async findOne(
    agencyId: string,
    stationId: string,
  ): Promise<StationResponseDto> {
    await this.providersService.findOneOrFail(agencyId);
    const station = await this.stationsRepo.findOne({
      relations: { location: true, agency: true },
      where: { agencyId, locationId: stationId },
    });
    if (!station) {
      throw new NotFoundException(`Station ${stationId} not found`);
    }
    const [response] = await this.withStatus([station], true);
    return response;
  }

  /**
   * Stations of bike sharing agencies (all, or one). With lat and lon,
   * ST_DWithin on the GiST index of locations.geom keeps those within the
   * radius, nearest first, with their distance.
   */
  private async findStations(
    query: NearbyQueryDto,
    agencyId?: string,
  ): Promise<StationResponseDto[]> {
    const qb = this.stationsRepo
      .createQueryBuilder('station')
      .innerJoinAndSelect('station.location', 'location')
      .innerJoinAndSelect('station.agency', 'agency')
      .where('agency.agencyType = :type', { type: TAgencyType.BIKE_SHARING });
    if (agencyId) qb.andWhere('station.agencyId = :agencyId', { agencyId });

    const { lat, lon, radius } = query;
    if (lat === undefined || lon === undefined) {
      const stations = await qb.orderBy('station.name', 'ASC').getMany();
      return this.withStatus(stations as LoadedStation[], false);
    }

    const { entities, raw } = await qb
      .addSelect(`ST_Distance(location.geom, ${POINT})`, 'distance')
      .andWhere(`ST_DWithin(location.geom, ${POINT}, :radius)`)
      .setParameters({ lat, lon, radius })
      .orderBy('distance', 'ASC')
      .getRawAndEntities<{ station_location_id: string; distance: number }>();

    const distanceOf = new Map(
      raw.map((row) => [row.station_location_id, Math.round(row.distance)]),
    );
    const responses = await this.withStatus(entities as LoadedStation[], true);
    return responses.map((response) =>
      Object.assign(response, { distance: distanceOf.get(response.stationId) }),
    );
  }

  /**
   * Our stations (fixed data from the database) with their live status from
   * OTP. A station that OTP does not know gets a null status, and so does
   * every station while OTP is down. `byIds` asks
   * OTP only for these stations (few of them); otherwise for all at once.
   */
  private async withStatus(
    stations: LoadedStation[],
    byIds: boolean,
  ): Promise<StationResponseDto[]> {
    if (stations.length === 0) return [];

    const otpIdOf = (station: LoadedStation): string | null =>
      station.agency.otpFeedId
        ? toOtpId(station.agency.otpFeedId, station.sourceId)
        : null;
    const ids = stations.map(otpIdOf).filter((id): id is string => id !== null);
    const statuses =
      ids.length === 0 ? [] : await this.fetchStatuses(byIds ? ids : undefined);
    const statusById = new Map(
      statuses.map((status) => [status.stationId, status]),
    );

    return stations.map((station) => {
      const otpId = otpIdOf(station);
      const otp = otpId ? statusById.get(otpId) : undefined;
      return {
        stationId: station.locationId,
        agencyId: station.agencyId,
        sourceId: station.sourceId,
        name: station.name,
        shortName: station.shortName,
        capacity: station.capacity,
        isChargingStation: station.isChargingStation,
        geom: {
          type: 'Point',
          coordinates: [
            station.location.geom.coordinates[0],
            station.location.geom.coordinates[1],
          ],
        },
        rentalUris: toRentalUris(otp?.rentalUris),
        status: otp ? toStatus(otp) : null,
      };
    });
  }

  /**
   * The live statuses from OTP, or none if OTP is down: the stations
   * themselves come from the database, so they are still served.
   */
  private async fetchStatuses(
    ids?: string[],
  ): Promise<OtpRentalStationStatus[]> {
    try {
      return await this.otpService.getRentalStationStatuses(ids);
    } catch (error) {
      // OtpService already logged the cause
      this.logger.warn(
        `Serving stations without live status: ${String(error)}`,
      );
      return [];
    }
  }
}
