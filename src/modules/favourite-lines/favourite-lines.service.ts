import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { Route } from '../../database/entities/gtfs/route.entity';
import {
  FAVOURITE_LINES_PK,
  FavouriteLine,
} from '../../database/entities/user/favourite-line.entity';
import { toLineResponse } from '../lines/helpers/line-response.helper';
import { CreateFavouriteLineDto } from './dto/create-favourite-line.dto';
import { FavouriteLineResponseDto } from './dto/favourite-line-response.dto';
import { UpdateFavouriteLineDto } from './dto/update-favourite-line.dto';

const PG_UNIQUE_VIOLATION = '23505';

/** True for the error of saving the same line twice for one user. */
function isDuplicate(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }
  const { code, constraint } = error.driverError as {
    code?: string;
    constraint?: string;
  };
  return code === PG_UNIQUE_VIOLATION && constraint === FAVOURITE_LINES_PK;
}

function toResponse(
  favourite: FavouriteLine,
  route: Route,
): FavouriteLineResponseDto {
  return {
    routeId: favourite.routeId,
    name: favourite.name,
    color: favourite.color,
    line: toLineResponse(route),
  };
}

@Injectable()
export class FavouriteLinesService {
  constructor(
    @InjectRepository(FavouriteLine)
    private readonly favouritesRepo: Repository<FavouriteLine>,
    @InjectRepository(Route) private readonly routesRepo: Repository<Route>,
  ) {}

  async findAll(userId: string): Promise<FavouriteLineResponseDto[]> {
    const favourites = await this.favouritesRepo.find({
      where: { userId },
      relations: { route: true },
      order: { name: 'ASC' },
    });
    return favourites.map((favourite) =>
      toResponse(favourite, favourite.route),
    );
  }

  async create(
    userId: string,
    dto: CreateFavouriteLineDto,
  ): Promise<FavouriteLineResponseDto> {
    const route = await this.routesRepo.findOneBy({ routeId: dto.routeId });
    if (!route) {
      throw new NotFoundException(`Line ${dto.routeId} not found`);
    }
    const favourite = this.favouritesRepo.create({
      userId,
      // The id as Postgres gives it, so it matches line.routeId
      routeId: route.routeId,
      // chk_routes_name: a line always has one of the two names
      name: dto.name ?? route.routeShortName ?? route.routeLongName!,
      color: dto.color ?? route.routeColor,
    });
    try {
      // insert, not save: with a composite key, save would update an
      // existing row instead of failing
      await this.favouritesRepo.insert(favourite);
    } catch (error) {
      // The primary key also covers two requests at the same time
      if (isDuplicate(error)) {
        throw new ConflictException('Line already saved as frequent');
      }
      throw error;
    }
    return toResponse(favourite, route);
  }

  async update(
    userId: string,
    routeId: string,
    dto: UpdateFavouriteLineDto,
  ): Promise<FavouriteLineResponseDto> {
    const changes: Partial<Pick<FavouriteLine, 'name' | 'color'>> = {};
    if (dto.name !== undefined) {
      changes.name = dto.name;
    }
    if (dto.color !== undefined) {
      changes.color = dto.color;
    }
    // One UPDATE of only the fields sent, not findOne + save: save writes back
    // every column of the copy it was given (undoing a concurrent edit) and
    // inserts the row again if it was deleted in between. An empty body is a
    // read.
    if (Object.keys(changes).length > 0) {
      const { affected } = await this.favouritesRepo.update(
        { userId, routeId },
        changes,
      );
      if (!affected) {
        throw notFrequent(routeId);
      }
    }
    const favourite = await this.favouritesRepo.findOne({
      where: { userId, routeId },
      relations: { route: true },
    });
    // Also when it was deleted right after the UPDATE
    if (!favourite) {
      throw notFrequent(routeId);
    }
    return toResponse(favourite, favourite.route);
  }

  async remove(userId: string, routeId: string): Promise<void> {
    const { affected } = await this.favouritesRepo.delete({ userId, routeId });
    if (!affected) {
      throw notFrequent(routeId);
    }
  }
}

function notFrequent(routeId: string): NotFoundException {
  return new NotFoundException(`Line ${routeId} is not frequent`);
}
