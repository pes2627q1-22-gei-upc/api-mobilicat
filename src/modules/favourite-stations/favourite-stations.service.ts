import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { DockingStation } from '../../database/entities/gbfs/docking-station.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import {
  FAVOURITE_DOCKING_STATIONS_PK,
  FavouriteDockingStation,
} from '../../database/entities/user/favourite-docking-station.entity';
import {
  FAVOURITE_STOPS_PK,
  FavouriteStop,
} from '../../database/entities/user/favourite-stop.entity';
import { CreateFavouriteStationDto } from './dto/create-favourite-station.dto';
import { FavouriteStationResponseDto } from './dto/favourite-station-response.dto';
import { UpdateFavouriteStationDto } from './dto/update-favourite-station.dto';
import { StationType } from './enums/station-type.enum';

const PG_UNIQUE_VIOLATION = '23505';

type Changes = Partial<Pick<FavouriteStop, 'name' | 'color'>>;

/** True for the error of saving the same station twice for one user. */
function isDuplicate(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }
  const { code, constraint } = error.driverError as {
    code?: string;
    constraint?: string;
  };
  return (
    code === PG_UNIQUE_VIOLATION &&
    (constraint === FAVOURITE_STOPS_PK ||
      constraint === FAVOURITE_DOCKING_STATIONS_PK)
  );
}

function pointOf(station: Stop | DockingStation): [number, number] {
  const [longitude, latitude] = station.geom.coordinates;
  return [longitude, latitude];
}

/** A favourite stop, loaded with its stop. */
function fromStop(
  favourite: Pick<FavouriteStop, 'name' | 'color'>,
  stop: Stop,
): FavouriteStationResponseDto {
  return {
    stationId: stop.stopId,
    type: StationType.STOP,
    name: favourite.name,
    color: favourite.color,
    stationName: stop.stopName,
    agencyId: stop.agencyId,
    geom: { type: 'Point', coordinates: pointOf(stop) },
  };
}

/** A favourite docking station, loaded with its station. */
function fromDockingStation(
  favourite: Pick<FavouriteDockingStation, 'name' | 'color'>,
  station: DockingStation,
): FavouriteStationResponseDto {
  return {
    stationId: station.stationId,
    type: StationType.DOCKING_STATION,
    name: favourite.name,
    color: favourite.color,
    stationName: station.name,
    agencyId: station.agencyId,
    geom: { type: 'Point', coordinates: pointOf(station) },
  };
}

/** Name and color of a favourite once the changes are applied. */
function withChanges(
  favourite: Pick<FavouriteStop, 'name' | 'color'>,
  changes: Changes,
): Pick<FavouriteStop, 'name' | 'color'> {
  return {
    name: changes.name ?? favourite.name,
    color: changes.color ?? favourite.color,
  };
}

function changesOf(dto: UpdateFavouriteStationDto): Changes {
  const changes: Changes = {};
  if (dto.name !== undefined) {
    changes.name = dto.name;
  }
  if (dto.color !== undefined) {
    changes.color = dto.color;
  }
  return changes;
}

/**
 * Favourite stops and favourite docking stations, in their own tables, as
 * one list of "stations". The id of a stop and of a docking station never
 * match, so `stationId` alone says which one it is.
 */
@Injectable()
export class FavouriteStationsService {
  constructor(
    @InjectRepository(FavouriteStop)
    private readonly favouriteStopsRepo: Repository<FavouriteStop>,
    @InjectRepository(FavouriteDockingStation)
    private readonly favouriteDockingStationsRepo: Repository<FavouriteDockingStation>,
    @InjectRepository(Stop) private readonly stopsRepo: Repository<Stop>,
    @InjectRepository(DockingStation)
    private readonly dockingStationsRepo: Repository<DockingStation>,
  ) {}

  /** Both kinds, by name. */
  async findAll(userId: string): Promise<FavouriteStationResponseDto[]> {
    const [stops, dockingStations] = await Promise.all([
      this.favouriteStopsRepo.find({
        where: { userId },
        relations: { stop: true },
      }),
      this.favouriteDockingStationsRepo.find({
        where: { userId },
        relations: { station: true },
      }),
    ]);
    return [
      ...stops.map((favourite) => fromStop(favourite, favourite.stop)),
      ...dockingStations.map((favourite) =>
        fromDockingStation(favourite, favourite.station),
      ),
    ].sort((a, b) => a.name.localeCompare(b.name));
  }

  async create(
    userId: string,
    dto: CreateFavouriteStationDto,
  ): Promise<FavouriteStationResponseDto> {
    const { stationId, name, color } = dto;
    try {
      const stop = await this.stopsRepo.findOneBy({ stopId: stationId });
      if (stop) {
        await this.favouriteStopsRepo.insert({
          userId,
          stopId: stationId,
          name,
          color,
        });
        return fromStop(dto, stop);
      }
      const station = await this.dockingStationsRepo.findOneBy({ stationId });
      if (station) {
        await this.favouriteDockingStationsRepo.insert({
          userId,
          stationId,
          name,
          color,
        });
        return fromDockingStation(dto, station);
      }
    } catch (error) {
      // The primary key also covers two requests at the same time
      if (isDuplicate(error)) {
        throw new ConflictException('Station already saved as frequent');
      }
      throw error;
    }
    throw new NotFoundException(`Station ${stationId} not found`);
  }

  async update(
    userId: string,
    stationId: string,
    dto: UpdateFavouriteStationDto,
  ): Promise<FavouriteStationResponseDto> {
    const changes = changesOf(dto);
    const hasChanges = Object.keys(changes).length > 0;

    const favouriteStop = await this.favouriteStopsRepo.findOne({
      where: { userId, stopId: stationId },
      relations: { stop: true },
    });
    if (favouriteStop) {
      if (hasChanges) {
        await this.favouriteStopsRepo.update(
          { userId, stopId: stationId },
          changes,
        );
      }
      return fromStop(withChanges(favouriteStop, changes), favouriteStop.stop);
    }

    const favouriteStation = await this.favouriteDockingStationsRepo.findOne({
      where: { userId, stationId },
      relations: { station: true },
    });
    if (favouriteStation) {
      if (hasChanges) {
        await this.favouriteDockingStationsRepo.update(
          { userId, stationId },
          changes,
        );
      }
      return fromDockingStation(
        withChanges(favouriteStation, changes),
        favouriteStation.station,
      );
    }
    throw notFrequent(stationId);
  }

  async remove(userId: string, stationId: string): Promise<void> {
    const [stops, dockingStations] = await Promise.all([
      this.favouriteStopsRepo.delete({ userId, stopId: stationId }),
      this.favouriteDockingStationsRepo.delete({ userId, stationId }),
    ]);
    if (!stops.affected && !dockingStations.affected) {
      throw notFrequent(stationId);
    }
  }
}

function notFrequent(stationId: string): NotFoundException {
  return new NotFoundException(`Station ${stationId} is not frequent`);
}
