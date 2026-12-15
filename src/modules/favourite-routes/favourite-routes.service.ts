import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Point } from 'geojson';
import { DataSource, Repository } from 'typeorm';
import { DockingStation } from '../../database/entities/gbfs/docking-station.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import type { StopTime } from '../../database/entities/gtfs/stop-time.entity';
import { PersonalizedRoute } from '../../database/entities/route/personalized-route.entity';
import { Stretch } from '../../database/entities/route/stretch.entity';
import { FavouriteRoute } from '../../database/entities/user/favourite-route.entity';
import { TPlace, TStretchMode } from '../../database/enums';
import { fromOtpId } from '../otp/otp-id.helper';
import { CreateFavouriteRouteDto } from './dto/create-favourite-route.dto';
import { FavouriteRouteResponseDto } from './dto/favourite-route-response.dto';
import type { OtpLegDto, OtpPlaceDto } from './dto/otp-itinerary.dto';
import {
  StretchPlaceDto,
  StretchResponseDto,
} from './dto/stretch-response.dto';
import { UpdateFavouriteRouteDto } from './dto/update-favourite-route.dto';
import { OTP_MODES } from './enums/otp-mode.enum';
import {
  isPublicTransport,
  secondsBetween,
  toLocalTime,
  weekdayColumns,
  weekdaysOf,
} from './itinerary.helpers';

const WITH_ROUTE = {
  personalizedRoute: {
    stretches: {
      fromStop: true,
      toStop: true,
      fromStation: true,
      toStation: true,
      route: true,
      fromStopTime: { stop: true },
      toStopTime: { stop: true },
    },
  },
} as const;

const STRETCHES_IN_ORDER = {
  personalizedRoute: { stretches: { sequence: 'ASC' } },
} as const;

const INITIAL_FIABILITY = 1;

/** One end of a stretch, as it is stored. */
interface ResolvedPlace {
  type: TPlace;
  geom: Point;
  stopId: string | null;
  stationId: string | null;
}

interface ResolvedTimes {
  startTime: string;
  endTime: string;
  medianTime: number;
}

type ResolvedLeg = ResolvedTimes &
  (
    | {
        mode: TStretchMode.PUBLIC_TRANSPORT;
        routeId: string | null;
        from: ResolvedPlace;
        to: ResolvedPlace;
      }
    | {
        mode: Exclude<TStretchMode, TStretchMode.PUBLIC_TRANSPORT>;
        from: ResolvedPlace;
        to: ResolvedPlace;
      }
  );

@Injectable()
export class FavouriteRoutesService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(FavouriteRoute)
    private readonly favouritesRepo: Repository<FavouriteRoute>,
    @InjectRepository(Route) private readonly routesRepo: Repository<Route>,
    @InjectRepository(Stop) private readonly stopsRepo: Repository<Stop>,
    @InjectRepository(DockingStation)
    private readonly dockingStationsRepo: Repository<DockingStation>,
  ) {}

  async findAll(userId: string): Promise<FavouriteRouteResponseDto[]> {
    const favourites = await this.favouritesRepo.find({
      where: { userId },
      relations: WITH_ROUTE,
      order: { name: 'ASC', ...STRETCHES_IN_ORDER },
    });
    return favourites.map(toResponse);
  }

  async create(
    userId: string,
    dto: CreateFavouriteRouteDto,
  ): Promise<FavouriteRouteResponseDto> {
    const { legs } = dto.itinerary;
    checkLegOrder(legs);
    const resolved: ResolvedLeg[] = [];
    for (const [index, leg] of legs.entries()) {
      resolved.push(await this.resolveLeg(leg, index));
    }

    const favouriteRouteId = await this.dataSource.transaction(
      async (manager) => {
        const route = await manager.save(
          manager.create(PersonalizedRoute, {
            startTime: toLocalTime(legs[0].startTime),
            endTime: toLocalTime(legs[legs.length - 1].endTime),
            medianOffset: 0,
          }),
        );
        for (const [sequence, leg] of resolved.entries()) {
          await manager.save(
            manager.create(Stretch, {
              personalizedRouteId: route.personalizedRouteId,
              sequence,
              ...stretchFields(leg),
            }),
          );
        }
        const favourite = await manager.save(
          manager.create(FavouriteRoute, {
            userId,
            personalizedRouteId: route.personalizedRouteId,
            name: dto.name,
            ...weekdayColumns(dto.weekdays),
            targetTime: dto.targetTime,
            timePreference: dto.timePreference,
          }),
        );
        return favourite.favouriteRouteId;
      },
    );
    return toResponse(await this.findOneOrFail(userId, favouriteRouteId));
  }

  async update(
    userId: string,
    favouriteRouteId: string,
    dto: UpdateFavouriteRouteDto,
  ): Promise<FavouriteRouteResponseDto> {
    const favourite = await this.favouritesRepo.findOneBy({
      userId,
      favouriteRouteId,
    });
    if (!favourite) {
      throw notFrequent(favouriteRouteId);
    }
    if (dto.name !== undefined) {
      favourite.name = dto.name;
    }
    if (dto.weekdays !== undefined) {
      Object.assign(favourite, weekdayColumns(dto.weekdays));
    }
    if (dto.targetTime !== undefined) {
      favourite.targetTime = dto.targetTime;
    }
    if (dto.timePreference !== undefined) {
      favourite.timePreference = dto.timePreference;
    }
    await this.favouritesRepo.save(favourite);
    return toResponse(await this.findOneOrFail(userId, favouriteRouteId));
  }

  async remove(userId: string, favouriteRouteId: string): Promise<void> {
    const favourite = await this.favouritesRepo.findOneBy({
      userId,
      favouriteRouteId,
    });
    if (!favourite) {
      throw notFrequent(favouriteRouteId);
    }
    // Its stretches and this favourite go with it (ON DELETE CASCADE)
    await this.dataSource.manager.delete(PersonalizedRoute, {
      personalizedRouteId: favourite.personalizedRouteId,
    });
  }

  private async findOneOrFail(
    userId: string,
    favouriteRouteId: string,
  ): Promise<FavouriteRoute> {
    const favourite = await this.favouritesRepo.findOne({
      where: { userId, favouriteRouteId },
      relations: WITH_ROUTE,
      order: STRETCHES_IN_ORDER,
    });
    if (!favourite) {
      throw notFrequent(favouriteRouteId);
    }
    return favourite;
  }

  private async resolveLeg(
    leg: OtpLegDto,
    index: number,
  ): Promise<ResolvedLeg> {
    const mode = OTP_MODES[leg.mode];
    const times: ResolvedTimes = {
      startTime: toLocalTime(leg.startTime),
      endTime: toLocalTime(leg.endTime),
      medianTime: secondsBetween(leg.startTime, leg.endTime),
    };
    if (mode !== TStretchMode.PUBLIC_TRANSPORT) {
      return {
        mode,
        ...times,
        from: await this.resolvePlace(leg.from),
        to: await this.resolvePlace(leg.to),
      };
    }

    // Like a saved stop: the line and its stops, which are in our database
    // (trips are not synced from the planner)
    if (!hasStop(leg.from) || !hasStop(leg.to)) {
      throw new BadRequestException(
        `Leg ${index} is ${leg.mode}: it needs the stop of from and of to`,
      );
    }
    const [fromStop, toStop, line] = await Promise.all([
      this.findStop(leg.from),
      this.findStop(leg.to),
      leg.routeId ? this.routesRepo.findOneBy({ routeId: leg.routeId }) : null,
    ]);
    if (!fromStop)
      throw new NotFoundException(`Stop ${stopRef(leg.from)} not found`);
    if (!toStop)
      throw new NotFoundException(`Stop ${stopRef(leg.to)} not found`);
    if (leg.routeId && !line) {
      throw new NotFoundException(`Line ${leg.routeId} not found`);
    }
    return {
      mode,
      ...times,
      routeId: line?.routeId ?? null,
      from: stopPlace(fromStop),
      to: stopPlace(toStop),
    };
  }

  /** The stop of the place, by our id or else by the planner's. */
  private findStop(place: OtpPlaceDto): Promise<Stop | null> {
    if (place.stopId) return this.stopsRepo.findOneBy({ stopId: place.stopId });
    if (place.stop) return this.findByOtpId(this.stopsRepo, place.stop.gtfsId);
    return Promise.resolve(null);
  }

  /** The docking station of the place, by our id or else by the planner's. */
  private findStation(place: OtpPlaceDto): Promise<DockingStation | null> {
    if (place.stationId) {
      return this.dockingStationsRepo.findOneBy({ stationId: place.stationId });
    }
    if (place.vehicleRentalStation) {
      return this.findByOtpId(
        this.dockingStationsRepo,
        place.vehicleRentalStation.stationId,
      );
    }
    return Promise.resolve(null);
  }

  /** A stop or docking station we know, or else a bare point. */
  private async resolvePlace(place: OtpPlaceDto): Promise<ResolvedPlace> {
    const stop = await this.findStop(place);
    if (stop) {
      return stopPlace(stop);
    }
    const station = await this.findStation(place);
    if (station) {
      return {
        type: TPlace.STATION,
        geom: station.geom,
        stopId: null,
        stationId: station.stationId,
      };
    }
    return {
      type: TPlace.LOCATION,
      geom: { type: 'Point', coordinates: [place.lon, place.lat] },
      stopId: null,
      stationId: null,
    };
  }

  private findByOtpId<T extends Route | Stop | DockingStation>(
    repo: Repository<T>,
    otpId: string,
  ): Promise<T | null> {
    const parts = fromOtpId(otpId);
    if (!parts) {
      return Promise.resolve(null);
    }
    return repo.findOne({
      where: {
        sourceId: parts.sourceId,
        agency: { otpFeedId: parts.feedId },
      },
    } as Parameters<Repository<T>['findOne']>[0]);
  }
}

function hasStop(place: OtpPlaceDto): boolean {
  return Boolean(place.stopId ?? place.stop);
}

function stopRef(place: OtpPlaceDto): string | undefined {
  return place.stopId ?? place.stop?.gtfsId;
}

function stopPlace(stop: Stop): ResolvedPlace {
  return {
    type: TPlace.STOP,
    geom: stop.geom,
    stopId: stop.stopId,
    stationId: null,
  };
}

function notFrequent(favouriteRouteId: string): NotFoundException {
  return new NotFoundException(`Route ${favouriteRouteId} is not frequent`);
}

function checkLegOrder(legs: OtpLegDto[]): void {
  legs.forEach((leg, index) => {
    if (leg.endTime < leg.startTime) {
      throw new BadRequestException(`Leg ${index} ends before it starts`);
    }
    if (index > 0 && leg.startTime < legs[index - 1].endTime) {
      throw new BadRequestException(
        `Leg ${index} starts before leg ${index - 1} ends`,
      );
    }
  });
}

function stretchFields(leg: ResolvedLeg): Partial<Stretch> {
  const { startTime, endTime, medianTime } = leg;
  const common = {
    mode: leg.mode,
    startTime,
    endTime,
    medianTime,
    fiability: INITIAL_FIABILITY,
  };
  return {
    ...common,
    routeId: leg.mode === TStretchMode.PUBLIC_TRANSPORT ? leg.routeId : null,
    tripId: null,
    fromStopSequence: null,
    toStopSequence: null,
    fromType: leg.from.type,
    fromGeom: leg.from.geom,
    fromStopId: leg.from.stopId,
    fromStationId: leg.from.stationId,
    toType: leg.to.type,
    toGeom: leg.to.geom,
    toStopId: leg.to.stopId,
    toStationId: leg.to.stationId,
  };
}

function toResponse(favourite: FavouriteRoute): FavouriteRouteResponseDto {
  const route = favourite.personalizedRoute;
  return {
    favouriteRouteId: favourite.favouriteRouteId,
    personalizedRouteId: favourite.personalizedRouteId,
    name: favourite.name,
    weekdays: weekdaysOf(favourite),
    targetTime: favourite.targetTime.slice(0, 5),
    timePreference: favourite.timePreference,
    route: {
      startTime: route.startTime,
      endTime: route.endTime,
      medianOffset: route.medianOffset,
      stretches: route.stretches.map(toStretchResponse),
    },
  };
}

function toStretchResponse(stretch: Stretch): StretchResponseDto {
  // Saved with a trip (before trips were optional): its ends are stop times
  const byTrip = isPublicTransport(stretch.mode) && stretch.tripId !== null;
  const line = stretch.route;
  return {
    sequence: stretch.sequence,
    mode: stretch.mode,
    startTime: stretch.startTime,
    endTime: stretch.endTime,
    medianTime: stretch.medianTime,
    fiability: stretch.fiability,
    from: byTrip
      ? stopTimePlace(stretch.fromStopTime)
      : place(
          stretch.fromType,
          stretch.fromGeom,
          stretch.fromStop,
          stretch.fromStation,
        ),
    to: byTrip
      ? stopTimePlace(stretch.toStopTime)
      : place(
          stretch.toType,
          stretch.toGeom,
          stretch.toStop,
          stretch.toStation,
        ),
    tripId: stretch.tripId,
    routeId: stretch.routeId,
    lineName: line ? (line.routeShortName ?? line.routeLongName) : null,
  };
}

function stopTimePlace(stopTime: StopTime | null): StretchPlaceDto {
  if (!stopTime) {
    throw new Error('Public transport stretch without its stop time');
  }
  return {
    type: TPlace.STOP,
    id: stopTime.stop.stopId,
    name: stopTime.stop.stopName,
    geom: pointOf(stopTime.stop.geom),
  };
}

/** One end of another stretch. `stop` and `station` must be loaded. */
function place(
  type: TPlace | null,
  geom: Point | null,
  stop: Stop | null,
  station: DockingStation | null,
): StretchPlaceDto {
  if (!type || !geom) {
    throw new Error('Stretch without its place');
  }
  return {
    type,
    id: stop?.stopId ?? station?.stationId ?? null,
    name: stop?.stopName ?? station?.name ?? null,
    geom: pointOf(geom),
  };
}

function pointOf(geom: Point): StretchPlaceDto['geom'] {
  const [longitude, latitude] = geom.coordinates;
  return { type: 'Point', coordinates: [longitude, latitude] };
}
