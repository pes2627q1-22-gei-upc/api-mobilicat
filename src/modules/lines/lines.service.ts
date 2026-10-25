import { Injectable, NotImplementedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Route } from '../../database/entities/gtfs/route.entity';
import { StopTime } from '../../database/entities/gtfs/stop-time.entity';
import { Trip } from '../../database/entities/gtfs/trip.entity';
import { ProvidersService } from '../providers/providers.service';
import { LineDetailResponseDto } from './dto/line-detail-response.dto';
import { LineResponseDto } from './dto/line-response.dto';

@Injectable()
export class LinesService {
  constructor(
    @InjectRepository(Route) private readonly routesRepo: Repository<Route>,
    @InjectRepository(Trip) private readonly tripsRepo: Repository<Trip>,
    @InjectRepository(StopTime)
    private readonly stopTimesRepo: Repository<StopTime>,
    private readonly providersService: ProvidersService,
  ) {}

  /** Summaries of the lines of every agency, grouped with groupByAgency. */
  findAll(): Promise<Record<string, LineResponseDto[]>> {
    throw new NotImplementedException();
  }

  /** Summaries of the lines of one agency (404 if it does not exist). */
  findByAgency(_agencyId: string): Promise<LineResponseDto[]> {
    throw new NotImplementedException();
  }

  /**
   * One line with its directions. The model has no route → stops relation:
   * each direction takes the trip with the most stop_times as the
   * representative one, and its stop_times give the stops in order.
   */
  findOne(_agencyId: string, _routeId: string): Promise<LineDetailResponseDto> {
    throw new NotImplementedException();
  }

  /** Summaries of the given lines, for /live/full. */
  findByIds(_routeIds: string[]): Promise<LineResponseDto[]> {
    throw new NotImplementedException();
  }
}
