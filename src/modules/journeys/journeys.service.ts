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
   * A dated trip with all its calls: decodes the id (decodeJourneyId),
   * checks with CalendarService.runsOn that the trip runs that day and
   * merges its stop_times with the realtime trip update. 404 if the agency
   * is unknown, the id is malformed or the trip does not run that day.
   */
  findOne(
    _agencyId: string,
    _journeyId: string,
  ): Promise<JourneyDetailResponseDto> {
    throw new NotImplementedException();
  }
}
