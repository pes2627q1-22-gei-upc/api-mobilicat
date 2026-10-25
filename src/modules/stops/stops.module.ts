import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StopRoute } from '../../database/entities/gtfs/stop-route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { ProvidersModule } from '../providers/providers.module';
import { StopsController } from './stops.controller';
import { StopsService } from './stops.service';

@Module({
  imports: [TypeOrmModule.forFeature([Stop, StopRoute]), ProvidersModule],
  controllers: [StopsController],
  providers: [StopsService],
  exports: [StopsService],
})
export class StopsModule {}
