import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FavouriteRoute } from '../../database/entities/user/favourite-route.entity';
import { ScheduledTrip } from '../../database/entities/user/scheduled-trip.entity';
import { GoogleCalendarModule } from '../google-calendar/google-calendar.module';
import { ScheduledTripsController } from './scheduled-trips.controller';
import { ScheduledTripsService } from './scheduled-trips.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([ScheduledTrip, FavouriteRoute]),
    GoogleCalendarModule,
  ],
  controllers: [ScheduledTripsController],
  providers: [ScheduledTripsService],
  exports: [ScheduledTripsService],
})
export class ScheduledTripsModule {}
