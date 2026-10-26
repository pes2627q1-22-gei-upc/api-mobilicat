import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Not, Repository } from 'typeorm';
import { groupByAgency } from '../../common/helpers/group-by-agency.helper';
import { DockingStation } from '../../database/entities/gbfs/docking-station.entity';
import { Agency } from '../../database/entities/gtfs/agency.entity';
import { TStatus } from '../../database/enums';
import { toOtpId } from '../otp/otp-id.helper';
import { OtpService } from '../otp/otp.service';
import { ProvidersService } from '../providers/providers.service';
import { StationResponseDto } from './dto/station-response.dto';
import { StationStatusResponseDto } from './dto/station-status-response.dto';

const RENTAL_STATIONS_QUERY = `
  query RentalStations {
    vehicleRentalStations {
      stationId
      operative
      allowPickup
      allowDropoff
      availableVehicles { total byType { ...TypeCount } }
      availableSpaces { total byType { ...TypeCount } }
    }
  }

  fragment TypeCount on RentalVehicleTypeCount {
    count
    vehicleType { formFactor propulsionType }
  }
`;

interface OtpTypeCount {
  count: number;
  vehicleType: { formFactor: string; propulsionType: string };
}

interface OtpRentalStation {
  /** `network:station_id`, e.g. `bicing:1`. */
  stationId: string;
  operative: boolean;
  allowPickup: boolean;
  allowDropoff: boolean;
  availableVehicles: { total: number; byType: OtpTypeCount[] };
  availableSpaces: { total: number; byType: OtpTypeCount[] };
}

interface RentalStationsQueryResult {
  vehicleRentalStations: OtpRentalStation[];
}

/**
 * Counts keyed by vehicle type, e.g. `{ BICYCLE_HUMAN: 5 }`. OTP can repeat a
 * type: the vehicles of each repetition add up, the docks are shared.
 */
function countsByType(
  byType: OtpTypeCount[],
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

/** Live status of a station from OTP, in our format. */
function toStatus(station: OtpRentalStation): StationStatusResponseDto {
  return {
    // OTP does not give GBFS last_reported: this is the time of the query
    lastReported: new Date(),
    numBikesAvailable: station.availableVehicles.total,
    numBikesDisabled: null,
    numDocksAvailable: station.availableSpaces.total,
    numDocksDisabled: null,
    vehicleTypesAvailable: countsByType(
      station.availableVehicles.byType,
      'sum',
    ),
    vehicleDocksAvailable: countsByType(
      station.availableSpaces.byType,
      'first',
    ),
    status: station.operative ? TStatus.IN_SERVICE : TStatus.STOPPED,
    isInstalled: station.operative,
    isRenting: station.allowPickup,
    isReturning: station.allowDropoff,
  };
}

@Injectable()
export class StationsService {
  constructor(
    @InjectRepository(DockingStation)
    private readonly stationsRepo: Repository<DockingStation>,
    @InjectRepository(Agency) private readonly agenciesRepo: Repository<Agency>,
    private readonly providersService: ProvidersService,
    private readonly otpService: OtpService,
  ) {}

  /** Docking stations of every bike sharing agency in OTP, grouped. */
  async findAll(): Promise<Record<string, StationResponseDto[]>> {
    const agencies = await this.agenciesRepo.find({
      where: { otpFeedId: Not(IsNull()) },
    });
    const stations = await this.stationsRepo.find({
      relations: { location: true },
      where: { agencyId: In(agencies.map((agency) => agency.agencyId)) },
    });
    return groupByAgency(await this.withStatus(agencies, stations));
  }

  /** Stations of one agency (404 if it does not exist). */
  async findByAgency(agencyId: string): Promise<StationResponseDto[]> {
    const agency = await this.providersService.findOneOrFail(agencyId);
    const stations = await this.stationsRepo.find({
      relations: { location: true },
      where: { agencyId },
    });
    return this.withStatus([agency], stations);
  }

  /** One station with its live status (404 if it does not exist). */
  async findOne(
    agencyId: string,
    stationId: string,
  ): Promise<StationResponseDto> {
    const agency = await this.providersService.findOneOrFail(agencyId);
    const station = await this.stationsRepo.findOne({
      relations: { location: true },
      where: { agencyId, locationId: stationId },
    });
    if (!station) {
      throw new NotFoundException(`Station ${stationId} not found`);
    }
    const [response] = await this.withStatus([agency], [station]);
    return response;
  }

  /**
   * Our stations (fixed data from the database) with their live status from
   * OTP. A station that OTP does not know gets a null status.
   */
  private async withStatus(
    agencies: Agency[],
    stations: DockingStation[],
  ): Promise<StationResponseDto[]> {
    if (stations.length === 0) {
      return [];
    }

    const data = await this.otpService.graphql<RentalStationsQueryResult>(
      RENTAL_STATIONS_QUERY,
    );
    const otpStationById = new Map(
      data.vehicleRentalStations.map((station) => [station.stationId, station]),
    );
    const feedOf = new Map(
      agencies.map((agency) => [agency.agencyId, agency.otpFeedId]),
    );

    return stations.map((station) => {
      const feedId = feedOf.get(station.agencyId);
      const otpStation = feedId
        ? otpStationById.get(toOtpId(feedId, station.sourceId))
        : undefined;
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
        status: otpStation ? toStatus(otpStation) : null,
      };
    });
  }
}
