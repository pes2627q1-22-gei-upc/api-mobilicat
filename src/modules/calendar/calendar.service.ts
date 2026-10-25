import { Injectable, NotImplementedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CalendarDate } from '../../database/entities/gtfs/calendar-date.entity';
import { Calendar } from '../../database/entities/gtfs/calendar.entity';

/** Which GTFS services run on a service date. */
@Injectable()
export class CalendarService {
  constructor(
    @InjectRepository(Calendar)
    private readonly calendarsRepo: Repository<Calendar>,
    @InjectRepository(CalendarDate)
    private readonly calendarDatesRepo: Repository<CalendarDate>,
  ) {}

  /**
   * Services of the agency that run on the date: calendars whose weekday and
   * date range match, plus the SERVICE_ADDED calendar_dates and minus the
   * SERVICE_REMOVED ones.
   */
  findActiveServiceIds(
    _agencyId: string,
    _serviceDate: string,
  ): Promise<string[]> {
    throw new NotImplementedException();
  }

  /** Same rule for one service, e.g. to check the date of a journey. */
  runsOn(_serviceId: string, _serviceDate: string): Promise<boolean> {
    throw new NotImplementedException();
  }
}
