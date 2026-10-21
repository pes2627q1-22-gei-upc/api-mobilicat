import { Injectable, NotImplementedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StopTime } from '../../database/entities/gtfs/stop-time.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { CalendarService } from '../calendar/calendar.service';
import { HandlersService } from '../handlers/handlers.service';
import { ProvidersService } from '../providers/providers.service';
import { RealtimeService } from '../realtime/realtime.service';
import { DepartureBoardResponseDto } from './dto/departure-board-response.dto';
import { DeparturesQueryDto } from './dto/departures-query.dto';

@Injectable()
export class DeparturesService {
  constructor(
    @InjectRepository(Stop) private readonly stopsRepo: Repository<Stop>,
    @InjectRepository(StopTime)
    private readonly stopTimesRepo: Repository<StopTime>,
    private readonly providersService: ProvidersService,
    private readonly calendarService: CalendarService,
    private readonly realtimeService: RealtimeService,
    private readonly handlersService: HandlersService,
  ) {}

  /**
   * Departure board of a stop. For each date of serviceDatesAt(at), takes
   * the stop_times of the active services whose departure_time falls in the
   * window (index stop_id, departure_time), with their trips; then applies
   * the realtime trip updates and pages by (serviceDate, departureTime,
   * tripId) with the cursor. The coverage comes from HandlersService and
   * RealtimeService. 404 if the agency or the stop is unknown; 400 if `at`
   * is beyond the next 24 h or the cursor does not match the filters.
   */
  getBoard(
    _agencyId: string,
    _stopId: string,
    _query: DeparturesQueryDto,
  ): Promise<DepartureBoardResponseDto> {
    throw new NotImplementedException();
  }
}
