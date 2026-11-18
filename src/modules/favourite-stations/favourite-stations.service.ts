import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, QueryFailedError, Repository } from 'typeorm';
import { DockingStation } from '../../database/entities/gbfs/docking-station.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { FavouriteLocation } from '../../database/entities/user/favourite-location.entity';
import { CreateFavouriteStationDto } from './dto/create-favourite-station.dto';
import { FavouriteStationResponseDto } from './dto/favourite-station-response.dto';
import { UpdateFavouriteStationDto } from './dto/update-favourite-station.dto';
import { StationType } from './enums/station-type.enum';

const PG_UNIQUE_VIOLATION = '23505';
const UNIQUE_USER_LOCATION = 'uq_favourite_locations_user_id_location_id';

interface Station {
  type: StationType;
  name: string | null;
  agencyId: string;
  coordinates: [number, number];
}

/** True for the error of saving the same station twice for one user. */
function isDuplicate(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }
  const { code, constraint } = error.driverError as {
    code?: string;
    constraint?: string;
  };
  return code === PG_UNIQUE_VIOLATION && constraint === UNIQUE_USER_LOCATION;
}

function toResponse(
  favourite: FavouriteLocation,
  station: Station,
): FavouriteStationResponseDto {
  return {
    stationId: favourite.locationId,
    type: station.type,
    name: favourite.name,
    color: favourite.color,
    stationName: station.name,
    agencyId: station.agencyId,
    geom: { type: 'Point', coordinates: station.coordinates },
  };
}

@Injectable()
export class FavouriteStationsService {
  constructor(
    @InjectRepository(FavouriteLocation)
    private readonly favouritesRepo: Repository<FavouriteLocation>,
    @InjectRepository(Stop) private readonly stopsRepo: Repository<Stop>,
    @InjectRepository(DockingStation)
    private readonly dockingStationsRepo: Repository<DockingStation>,
  ) {}

  async findAll(userId: string): Promise<FavouriteStationResponseDto[]> {
    const favourites = await this.favouritesRepo.find({
      where: { userId },
      order: { name: 'ASC' },
    });
    const stations = await this.findStations(
      favourites.map((favourite) => favourite.locationId),
    );
    return favourites.flatMap((favourite) => {
      const station = stations.get(favourite.locationId);
      return station ? [toResponse(favourite, station)] : [];
    });
  }

  async create(
    userId: string,
    dto: CreateFavouriteStationDto,
  ): Promise<FavouriteStationResponseDto> {
    const station = await this.findStationOrFail(dto.stationId);
    const favourite = this.favouritesRepo.create({
      userId,
      locationId: dto.stationId,
      name: dto.name,
      color: dto.color,
    });
    try {
      await this.favouritesRepo.save(favourite);
    } catch (error) {
      // The unique constraint also covers two requests at the same time
      if (isDuplicate(error)) {
        throw new ConflictException('Station already saved as frequent');
      }
      throw error;
    }
    return toResponse(favourite, station);
  }

  async update(
    userId: string,
    stationId: string,
    dto: UpdateFavouriteStationDto,
  ): Promise<FavouriteStationResponseDto> {
    const favourite = await this.findFavouriteOrFail(userId, stationId);
    if (dto.name !== undefined) {
      favourite.name = dto.name;
    }
    if (dto.color !== undefined) {
      favourite.color = dto.color;
    }
    await this.favouritesRepo.save(favourite);
    return toResponse(favourite, await this.findStationOrFail(stationId));
  }

  async remove(userId: string, stationId: string): Promise<void> {
    const { affected } = await this.favouritesRepo.delete({
      userId,
      locationId: stationId,
    });
    if (!affected) {
      throw new NotFoundException(`Station ${stationId} is not frequent`);
    }
  }

  private async findFavouriteOrFail(
    userId: string,
    stationId: string,
  ): Promise<FavouriteLocation> {
    const favourite = await this.favouritesRepo.findOneBy({
      userId,
      locationId: stationId,
    });
    if (!favourite) {
      throw new NotFoundException(`Station ${stationId} is not frequent`);
    }
    return favourite;
  }

  private async findStationOrFail(stationId: string): Promise<Station> {
    const station = (await this.findStations([stationId])).get(stationId);
    if (!station) {
      throw new NotFoundException(`Station ${stationId} not found`);
    }
    return station;
  }

  private async findStations(ids: string[]): Promise<Map<string, Station>> {
    const stations = new Map<string, Station>();
    if (ids.length === 0) {
      return stations;
    }
    const where = { locationId: In(ids) };
    const [stops, dockingStations] = await Promise.all([
      this.stopsRepo.find({ relations: { location: true }, where }),
      this.dockingStationsRepo.find({ relations: { location: true }, where }),
    ]);
    for (const stop of stops) {
      stations.set(stop.locationId, {
        type: StationType.STOP,
        name: stop.stopName,
        agencyId: stop.agencyId,
        coordinates: pointOf(stop),
      });
    }
    for (const dockingStation of dockingStations) {
      stations.set(dockingStation.locationId, {
        type: StationType.DOCKING_STATION,
        name: dockingStation.name,
        agencyId: dockingStation.agencyId,
        coordinates: pointOf(dockingStation),
      });
    }
    return stations;
  }
}

function pointOf(station: Stop | DockingStation): [number, number] {
  const [longitude, latitude] = station.location.geom.coordinates;
  return [longitude, latitude];
}
