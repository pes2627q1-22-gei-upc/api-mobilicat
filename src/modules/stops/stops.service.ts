import { Injectable, NotImplementedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NearbyQueryDto } from '../../common/dto/nearby-query.dto';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { ProvidersService } from '../providers/providers.service';
import { StopDetailResponseDto } from './dto/stop-detail-response.dto';
import { StopResponseDto } from './dto/stop-response.dto';

@Injectable()
export class StopsService {
  constructor(
    @InjectRepository(Stop) private readonly stopsRepo: Repository<Stop>,
    @InjectRepository(Route) private readonly routesRepo: Repository<Route>,
    private readonly providersService: ProvidersService,
  ) {}

  /**
   * Stops of every agency, grouped with groupByAgency. With lat and lon, only
   * those within the radius (ST_DWithin on locations.geom), nearest first and
   * with their distance.
   */
  findAll(_query: NearbyQueryDto): Promise<Record<string, StopResponseDto[]>> {
    throw new NotImplementedException();
  }

  /** Stops of one agency (404 if it does not exist), with the same filter. */
  findByAgency(
    _agencyId: string,
    _query: NearbyQueryDto,
  ): Promise<StopResponseDto[]> {
    throw new NotImplementedException();
  }

  /** One stop with the lines that call at it: stop_times → trips → routes. */
  findOne(_agencyId: string, _stopId: string): Promise<StopDetailResponseDto> {
    throw new NotImplementedException();
  }

  /** Summaries of the given stops, for /live/full. */
  findByIds(_stopIds: string[]): Promise<StopResponseDto[]> {
    throw new NotImplementedException();
  }
}
