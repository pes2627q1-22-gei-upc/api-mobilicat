import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Route } from '../../database/entities/gtfs/route.entity';
import { StopTime } from '../../database/entities/gtfs/stop-time.entity';
import { Trip } from '../../database/entities/gtfs/trip.entity';
import { ProvidersModule } from '../providers/providers.module';
import { LinesController } from './lines.controller';
import { LinesService } from './lines.service';

@Module({
  imports: [TypeOrmModule.forFeature([Route, Trip, StopTime]), ProvidersModule],
  controllers: [LinesController],
  providers: [LinesService],
  exports: [LinesService],
})
export class LinesModule {}
