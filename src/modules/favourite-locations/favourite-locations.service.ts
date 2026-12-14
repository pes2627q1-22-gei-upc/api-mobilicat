import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Point } from 'geojson';
import { QueryFailedError, Repository } from 'typeorm';
import {
  FavouriteLocation,
  UNIQUE_FAVOURITE_LOCATION_POINT,
} from '../../database/entities/user/favourite-location.entity';
import { CreateFavouriteLocationDto } from './dto/create-favourite-location.dto';
import { FavouriteLocationResponseDto } from './dto/favourite-location-response.dto';
import { UpdateFavouriteLocationDto } from './dto/update-favourite-location.dto';

const PG_UNIQUE_VIOLATION = '23505';

type Changes = Partial<Pick<FavouriteLocation, 'name' | 'color' | 'geom'>>;

/** True for the error of saving the very same point twice for one user. */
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
    constraint === UNIQUE_FAVOURITE_LOCATION_POINT
  );
}

function pointOf(lat: number, lon: number): Point {
  // GeoJSON order: [longitude, latitude]
  return { type: 'Point', coordinates: [lon, lat] };
}

function toResponse(
  favourite: Pick<
    FavouriteLocation,
    'favouriteLocationId' | 'name' | 'color' | 'geom'
  >,
): FavouriteLocationResponseDto {
  const [longitude, latitude] = favourite.geom.coordinates;
  return {
    favouriteLocationId: favourite.favouriteLocationId,
    name: favourite.name,
    color: favourite.color,
    geom: { type: 'Point', coordinates: [longitude, latitude] },
  };
}

function alreadySaved(): ConflictException {
  return new ConflictException('This point is already a favourite location');
}

function notFavourite(favouriteLocationId: string): NotFoundException {
  return new NotFoundException(
    `Location ${favouriteLocationId} is not a favourite`,
  );
}

/**
 * Points on the map (home, work…) the user saved with a name and a color.
 * Each favourite keeps its own point, so nothing is shared with stops,
 * stations or other users.
 */
@Injectable()
export class FavouriteLocationsService {
  constructor(
    @InjectRepository(FavouriteLocation)
    private readonly favouritesRepo: Repository<FavouriteLocation>,
  ) {}

  async findAll(userId: string): Promise<FavouriteLocationResponseDto[]> {
    const favourites = await this.favouritesRepo.find({
      where: { userId },
      order: { name: 'ASC' },
    });
    return favourites.map(toResponse);
  }

  async create(
    userId: string,
    dto: CreateFavouriteLocationDto,
  ): Promise<FavouriteLocationResponseDto> {
    const favourite = this.favouritesRepo.create({
      userId,
      name: dto.name,
      color: dto.color,
      geom: pointOf(dto.lat, dto.lon),
    });
    try {
      await this.favouritesRepo.insert(favourite);
    } catch (error) {
      // The unique constraint also covers two requests at the same time
      if (isDuplicate(error)) {
        throw alreadySaved();
      }
      throw error;
    }
    return toResponse(favourite);
  }

  async update(
    userId: string,
    favouriteLocationId: string,
    dto: UpdateFavouriteLocationDto,
  ): Promise<FavouriteLocationResponseDto> {
    const changes: Changes = {};
    if (dto.name !== undefined) {
      changes.name = dto.name;
    }
    if (dto.color !== undefined) {
      changes.color = dto.color;
    }
    // The DTO only lets lat and lon through together
    if (dto.lat !== undefined && dto.lon !== undefined) {
      changes.geom = pointOf(dto.lat, dto.lon);
    }

    // An empty body is a read. UPDATE of only the fields sent, in one
    // statement, so a DELETE at the same time either goes first (404) or
    // after.
    if (Object.keys(changes).length > 0) {
      try {
        const { affected } = await this.favouritesRepo.update(
          { userId, favouriteLocationId },
          changes,
        );
        if (!affected) {
          throw notFavourite(favouriteLocationId);
        }
      } catch (error) {
        // Moved onto another favourite location of the user
        if (isDuplicate(error)) {
          throw alreadySaved();
        }
        throw error;
      }
    }

    const favourite = await this.favouritesRepo.findOneBy({
      userId,
      favouriteLocationId,
    });
    // Also when it was deleted right after the UPDATE
    if (!favourite) {
      throw notFavourite(favouriteLocationId);
    }
    return toResponse(favourite);
  }

  async remove(userId: string, favouriteLocationId: string): Promise<void> {
    const { affected } = await this.favouritesRepo.delete({
      userId,
      favouriteLocationId,
    });
    if (!affected) {
      throw notFavourite(favouriteLocationId);
    }
  }
}
