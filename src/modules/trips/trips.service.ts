import { Injectable, NotImplementedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Trip } from '../../database/entities/gtfs/trip.entity';
import { CalendarService } from '../calendar/calendar.service';
import { ProvidersService } from '../providers/providers.service';
import { ListTripsQueryDto } from './dto/list-trips-query.dto';
import { TripDetailResponseDto } from './dto/trip-detail-response.dto';
import { TripResponseDto } from './dto/trip-response.dto';

@Injectable()
export class TripsService {
  constructor(
    @InjectRepository(Trip) private readonly tripsRepo: Repository<Trip>,
    private readonly providersService: ProvidersService,
    private readonly calendarService: CalendarService,
  ) {}

  /**
   * Trips that run on query.date (default: today in each agency's time zone)
   * and optionally belong to one line, grouped with groupByAgency. The
   * active services come from CalendarService.findActiveServiceIds.
   */
  findAll(
    _query: ListTripsQueryDto,
  ): Promise<Record<string, TripResponseDto[]>> {
    throw new NotImplementedException();
  }

  /** Same, for one agency (404 if it does not exist). */
  findByAgency(
    _agencyId: string,
    _query: ListTripsQueryDto,
  ): Promise<TripResponseDto[]> {
    throw new NotImplementedException();
  }

  /** One trip with its stop_times ordered by stop_sequence. */
  findOne(_agencyId: string, _tripId: string): Promise<TripDetailResponseDto> {
    throw new NotImplementedException();
  }

  /** Summaries of the given trips, for /live. */
  findByIds(_tripIds: string[]): Promise<TripResponseDto[]> {
    throw new NotImplementedException();
  }
}
