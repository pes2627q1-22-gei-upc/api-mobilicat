import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, type EntityManager, In, Repository } from 'typeorm';
import { DockingStation } from '../../database/entities/gbfs/docking-station.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { StopTime } from '../../database/entities/gtfs/stop-time.entity';
import { Trip } from '../../database/entities/gtfs/trip.entity';
import { Location } from '../../database/entities/location/location.entity';
import { PersonalizedRoute } from '../../database/entities/route/personalized-route.entity';
import { Stretch } from '../../database/entities/route/stretch.entity';
import { FavouriteRoute } from '../../database/entities/user/favourite-route.entity';
import { TStretchMode } from '../../database/enums';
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
      fromLocation: true,
      toLocation: true,
      fromStopTime: { stop: { location: true } },
      toStopTime: { stop: { location: true } },
    },
  },
} as const;

const STRETCHES_IN_ORDER = {
  personalizedRoute: { stretches: { sequence: 'ASC' } },
} as const;

const INITIAL_FIABILITY = 1;

const DELETE_UNUSED_POINTS = `
  DELETE FROM locations l
  WHERE l.location_id = ANY($1::uuid[])
    AND NOT EXISTS (SELECT 1 FROM stops s WHERE s.location_id = l.location_id)
    AND NOT EXISTS (SELECT 1 FROM docking_stations d WHERE d.location_id = l.location_id)
    AND NOT EXISTS (SELECT 1 FROM parkings p WHERE p.location_id = l.location_id)
    AND NOT EXISTS (SELECT 1 FROM favourite_locations f WHERE f.location_id = l.location_id)
    AND NOT EXISTS (SELECT 1 FROM incidents i WHERE i.location_id = l.location_id)
    AND NOT EXISTS (
      SELECT 1 FROM stretches t
      WHERE t.from_location_id = l.location_id OR t.to_location_id = l.location_id
    )`;

type ResolvedPlace = { locationId: string } | { coordinates: [number, number] };

interface ResolvedTimes {
  startTime: string;
  endTime: string;
  medianTime: number;
}

type ResolvedLeg = ResolvedTimes &
  (
    | {
        mode: TStretchMode.PUBLIC_TRANSPORT;
        tripId: string;
        fromStopSequence: number;
        toStopSequence: number;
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
    @InjectRepository(Trip) private readonly tripsRepo: Repository<Trip>,
    @InjectRepository(StopTime)
    private readonly stopTimesRepo: Repository<StopTime>,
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
              ...(await stretchFields(manager, leg)),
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
    const favourite = await this.findOneOrFail(userId, favouriteRouteId);
    const pointIds = new Set(
      favourite.personalizedRoute.stretches.flatMap((stretch) =>
        [stretch.fromLocationId, stretch.toLocationId].filter(
          (id): id is string => id !== null,
        ),
      ),
    );
    await this.dataSource.transaction(async (manager) => {
      await manager.delete(PersonalizedRoute, {
        personalizedRouteId: favourite.personalizedRouteId,
      });
      if (pointIds.size > 0) {
        await manager.query(DELETE_UNUSED_POINTS, [[...pointIds]]);
      }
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

    const tripOtpId = leg.trip?.gtfsId;
    const fromOtpStop = leg.from.stop?.gtfsId;
    const toOtpStop = leg.to.stop?.gtfsId;
    if (!tripOtpId || !fromOtpStop || !toOtpStop) {
      throw new BadRequestException(
        `Leg ${index} is ${leg.mode}: it needs trip, from.stop and to.stop`,
      );
    }
    const [trip, fromStop, toStop] = await Promise.all([
      this.findByOtpId(this.tripsRepo, tripOtpId),
      this.findByOtpId(this.stopsRepo, fromOtpStop),
      this.findByOtpId(this.stopsRepo, toOtpStop),
    ]);
    if (!trip) throw new NotFoundException(`Trip ${tripOtpId} not found`);
    if (!fromStop) throw new NotFoundException(`Stop ${fromOtpStop} not found`);
    if (!toStop) throw new NotFoundException(`Stop ${toOtpStop} not found`);

    const stopTimes = await this.stopTimesRepo.find({
      where: {
        tripId: trip.tripId,
        stopId: In([fromStop.locationId, toStop.locationId]),
      },
      order: { stopSequence: 'ASC' },
    });
    const board = stopTimes.find((st) => st.stopId === fromStop.locationId);
    const alight =
      board &&
      stopTimes.find(
        (st) =>
          st.stopId === toStop.locationId &&
          st.stopSequence > board.stopSequence,
      );
    if (!board || !alight) {
      throw new NotFoundException(
        `Trip ${tripOtpId} does not go from ${fromOtpStop} to ${toOtpStop}`,
      );
    }
    return {
      mode,
      ...times,
      tripId: trip.tripId,
      fromStopSequence: board.stopSequence,
      toStopSequence: alight.stopSequence,
    };
  }

  private async resolvePlace(place: OtpPlaceDto): Promise<ResolvedPlace> {
    const known =
      (place.stop &&
        (await this.findByOtpId(this.stopsRepo, place.stop.gtfsId))) ||
      (place.vehicleRentalStation &&
        (await this.findByOtpId(
          this.dockingStationsRepo,
          place.vehicleRentalStation.stationId,
        )));
    return known
      ? { locationId: known.locationId }
      : { coordinates: [place.lon, place.lat] };
  }

  private findByOtpId<T extends Trip | Stop | DockingStation>(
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

async function stretchFields(
  manager: EntityManager,
  leg: ResolvedLeg,
): Promise<Partial<Stretch>> {
  const { startTime, endTime, medianTime } = leg;
  const common = {
    mode: leg.mode,
    startTime,
    endTime,
    medianTime,
    fiability: INITIAL_FIABILITY,
  };
  if (leg.mode === TStretchMode.PUBLIC_TRANSPORT) {
    return {
      ...common,
      tripId: leg.tripId,
      fromStopSequence: leg.fromStopSequence,
      toStopSequence: leg.toStopSequence,
      fromLocationId: null,
      toLocationId: null,
    };
  }
  return {
    ...common,
    tripId: null,
    fromStopSequence: null,
    toStopSequence: null,
    fromLocationId: await locationIdOf(manager, leg.from),
    toLocationId: await locationIdOf(manager, leg.to),
  };
}

async function locationIdOf(
  manager: EntityManager,
  place: ResolvedPlace,
): Promise<string> {
  if ('locationId' in place) {
    return place.locationId;
  }
  const location = await manager.save(
    manager.create(Location, {
      geom: { type: 'Point', coordinates: place.coordinates },
    }),
  );
  return location.locationId;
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
  const publicTransport = isPublicTransport(stretch.mode);
  return {
    sequence: stretch.sequence,
    mode: stretch.mode,
    startTime: stretch.startTime,
    endTime: stretch.endTime,
    medianTime: stretch.medianTime,
    fiability: stretch.fiability,
    from: publicTransport
      ? stopPlace(stretch.fromStopTime)
      : pointPlace(stretch.fromLocation),
    to: publicTransport
      ? stopPlace(stretch.toStopTime)
      : pointPlace(stretch.toLocation),
    tripId: stretch.tripId,
  };
}

function stopPlace(stopTime: StopTime | null): StretchPlaceDto {
  if (!stopTime) {
    throw new Error('Public transport stretch without its stop time');
  }
  return {
    locationId: stopTime.stop.locationId,
    name: stopTime.stop.stopName,
    geom: pointOf(stopTime.stop.location),
  };
}

function pointPlace(location: Location | null): StretchPlaceDto {
  if (!location) {
    throw new Error('Stretch without its location');
  }
  return {
    locationId: location.locationId,
    name: null,
    geom: pointOf(location),
  };
}

function pointOf(location: Location): StretchPlaceDto['geom'] {
  const [longitude, latitude] = location.geom.coordinates;
  return { type: 'Point', coordinates: [longitude, latitude] };
}
