import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CalendarDate } from '../../database/entities/gtfs/calendar-date.entity';
import { Calendar } from '../../database/entities/gtfs/calendar.entity';
import { CalendarService } from './calendar.service';

/** No routes of its own: trips, departures and journeys use it. */
@Module({
  imports: [TypeOrmModule.forFeature([Calendar, CalendarDate])],
  providers: [CalendarService],
  exports: [CalendarService],
})
export class CalendarModule {}
