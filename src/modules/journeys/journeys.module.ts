import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Trip } from '../../database/entities/gtfs/trip.entity';
import { CalendarModule } from '../calendar/calendar.module';
import { ProvidersModule } from '../providers/providers.module';
import { RealtimeModule } from '../realtime/realtime.module';
import { JourneysController } from './journeys.controller';
import { JourneysService } from './journeys.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Trip]),
    ProvidersModule,
    CalendarModule,
    RealtimeModule,
  ],
  controllers: [JourneysController],
  providers: [JourneysService],
})
export class JourneysModule {}
