import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StopTime } from '../../database/entities/gtfs/stop-time.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { CalendarModule } from '../calendar/calendar.module';
import { HandlersModule } from '../handlers/handlers.module';
import { ProvidersModule } from '../providers/providers.module';
import { RealtimeModule } from '../realtime/realtime.module';
import { DeparturesController } from './departures.controller';
import { DeparturesService } from './departures.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Stop, StopTime]),
    ProvidersModule,
    CalendarModule,
    RealtimeModule,
    HandlersModule,
  ],
  controllers: [DeparturesController],
  providers: [DeparturesService],
})
export class DeparturesModule {}
