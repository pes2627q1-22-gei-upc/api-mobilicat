import { Injectable, NotImplementedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DockingStationStatus } from '../../database/entities/gbfs/docking-station-status.entity';
import { DockingStation } from '../../database/entities/gbfs/docking-station.entity';
import { ProvidersService } from '../providers/providers.service';
import { StationResponseDto } from './dto/station-response.dto';

@Injectable()
export class StationsService {
  constructor(
    @InjectRepository(DockingStation)
    private readonly stationsRepo: Repository<DockingStation>,
    @InjectRepository(DockingStationStatus)
    private readonly statusesRepo: Repository<DockingStationStatus>,
    private readonly providersService: ProvidersService,
  ) {}

  /**
   * Docking stations of every bike sharing agency, grouped with
   * groupByAgency, each with its latest status: DISTINCT ON (location_id)
   * ordered by last_reported DESC, which the primary key serves.
   */
  findAll(): Promise<Record<string, StationResponseDto[]>> {
    throw new NotImplementedException();
  }

  /** Stations of one agency (404 if it does not exist). */
  findByAgency(_agencyId: string): Promise<StationResponseDto[]> {
    throw new NotImplementedException();
  }

  /** One station with its latest status. */
  findOne(_agencyId: string, _stationId: string): Promise<StationResponseDto> {
    throw new NotImplementedException();
  }
}
