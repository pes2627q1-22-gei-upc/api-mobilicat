import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GoogleCalendarLink } from '../../database/entities/user/google-calendar-link.entity';
import { ScheduledTrip } from '../../database/entities/user/scheduled-trip.entity';
import { GoogleCalendarClient } from './google-calendar.client';
import { GoogleCalendarController } from './google-calendar.controller';
import { GoogleCalendarService } from './google-calendar.service';

/** Copy of the scheduled trips in the Google Calendar of each user. */
@Module({
  imports: [TypeOrmModule.forFeature([GoogleCalendarLink, ScheduledTrip])],
  controllers: [GoogleCalendarController],
  providers: [GoogleCalendarClient, GoogleCalendarService],
  exports: [GoogleCalendarService],
})
export class GoogleCalendarModule {}
