import { Injectable, NotImplementedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Trip } from '../../database/entities/gtfs/trip.entity';
import { CalendarService } from '../calendar/calendar.service';
import { ProvidersService } from '../providers/providers.service';
import { RealtimeService } from '../realtime/realtime.service';
import { JourneyDetailResponseDto } from './dto/journey-detail-response.dto';

@Injectable()
export class JourneysService {
  constructor(
    @InjectRepository(Trip) private readonly tripsRepo: Repository<Trip>,
    private readonly providersService: ProvidersService,
    private readonly calendarService: CalendarService,
    private readonly realtimeService: RealtimeService,
  ) {}

  /**
   * A dated trip with all its calls: decodes the id (decodeJourneyId), which
   * holds the GTFS trip_id and the service date. trips, services and
   * stop_times are not synced from OTP, so the calls of that run, with their
   * realtime data, come from OTP (trip.onServiceDate). 404 if the agency is
   * unknown, the id is malformed or the trip does not run that day.
   */
  findOne(
    _agencyId: string,
    _journeyId: string,
  ): Promise<JourneyDetailResponseDto> {
    throw new NotImplementedException();
  }
}
