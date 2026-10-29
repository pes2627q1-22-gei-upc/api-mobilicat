import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { plainToInstance } from 'class-transformer';
import { In, Repository } from 'typeorm';
import { NearbyQueryDto } from '../../common/dto/nearby-query.dto';
import { groupByAgency } from '../../common/helpers/group-by-agency.helper';
import { StopRoute } from '../../database/entities/gtfs/stop-route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { LineResponseDto } from '../lines/dto/line-response.dto';
import { ProvidersService } from '../providers/providers.service';
import { StopDetailResponseDto } from './dto/stop-detail-response.dto';
import { StopResponseDto } from './dto/stop-response.dto';

// The requested point, as a geography to compare with locations.geom
const POINT = 'ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography';

/** A stop (loaded with its location) in our format. */
export function toStopResponse(stop: Stop, distance?: number): StopResponseDto {
  return {
    stopId: stop.locationId,
    agencyId: stop.agencyId,
    sourceId: stop.sourceId,
    stopCode: stop.stopCode,
    stopName: stop.stopName,
    stopDesc: stop.stopDesc,
    isWheelchairBoarding: stop.isWheelchairBoarding,
    geom: {
      type: 'Point',
      coordinates: [
        stop.location.geom.coordinates[0],
        stop.location.geom.coordinates[1],
      ],
    },
    ...(distance === undefined ? {} : { distance }),
  };
}

@Injectable()
export class StopsService {
  constructor(
    @InjectRepository(Stop) private readonly stopsRepo: Repository<Stop>,
    @InjectRepository(StopRoute)
    private readonly stopRoutesRepo: Repository<StopRoute>,
    private readonly providersService: ProvidersService,
  ) {}

  /**
   * Stops of every agency, grouped with groupByAgency. With lat and lon, only
   * those within the radius, nearest first and with their distance.
   */
  async findAll(
    query: NearbyQueryDto,
  ): Promise<Record<string, StopResponseDto[]>> {
    return groupByAgency(await this.findStops(query));
  }

  /** Stops of one agency (404 if it does not exist), with the same filter. */
  async findByAgency(
    agencyId: string,
    query: NearbyQueryDto,
  ): Promise<StopResponseDto[]> {
    await this.providersService.findOneOrFail(agencyId);
    return this.findStops(query, agencyId);
  }

  /** One stop with the lines that call at it (from stop_routes). */
  async findOne(
    agencyId: string,
    stopId: string,
  ): Promise<StopDetailResponseDto> {
    await this.providersService.findOneOrFail(agencyId);
    const stop = await this.stopsRepo.findOne({
      relations: { location: true },
      where: { agencyId, locationId: stopId },
    });
    if (!stop) throw new NotFoundException(`Stop ${stopId} not found`);

    const stopRoutes = await this.stopRoutesRepo.find({
      relations: { route: true },
      where: { stopId },
      order: { route: { routeShortName: 'ASC', routeLongName: 'ASC' } },
    });
    return Object.assign(toStopResponse(stop), {
      lines: stopRoutes.map(({ route }) =>
        plainToInstance(LineResponseDto, route, {
          excludeExtraneousValues: true,
        }),
      ),
    });
  }

  /** Summaries of the given stops, for /live/full. */
  async findByIds(stopIds: string[]): Promise<StopResponseDto[]> {
    if (stopIds.length === 0) return [];

    const stops = await this.stopsRepo.find({
      relations: { location: true },
      where: { locationId: In(stopIds) },
    });
    return stops.map((stop) => toStopResponse(stop));
  }

  /**
   * Stops of every agency, or of one. With lat and lon, ST_DWithin on the
   * GiST index of locations.geom keeps those within the radius, nearest first.
   */
  private async findStops(
    query: NearbyQueryDto,
    agencyId?: string,
  ): Promise<StopResponseDto[]> {
    const qb = this.stopsRepo
      .createQueryBuilder('stop')
      .innerJoinAndSelect('stop.location', 'location');
    if (agencyId) qb.andWhere('stop.agencyId = :agencyId', { agencyId });

    const { lat, lon, radius } = query;
    if (lat === undefined || lon === undefined) {
      const stops = await qb.orderBy('stop.stopName', 'ASC').getMany();
      return stops.map((stop) => toStopResponse(stop));
    }

    const { entities, raw } = await qb
      .addSelect(`ST_Distance(location.geom, ${POINT})`, 'distance')
      .andWhere(`ST_DWithin(location.geom, ${POINT}, :radius)`)
      .setParameters({ lat, lon, radius })
      .orderBy('distance', 'ASC')
      .getRawAndEntities<{ stop_location_id: string; distance: number }>();

    const distanceOf = new Map(
      raw.map((row) => [row.stop_location_id, Math.round(row.distance)]),
    );
    return entities.map((stop) =>
      toStopResponse(stop, distanceOf.get(stop.locationId)),
    );
  }
}
