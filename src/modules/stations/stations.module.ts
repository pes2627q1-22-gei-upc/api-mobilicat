import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DockingStationStatus } from '../../database/entities/gbfs/docking-station-status.entity';
import { DockingStation } from '../../database/entities/gbfs/docking-station.entity';
import { ProvidersModule } from '../providers/providers.module';
import { StationsController } from './stations.controller';
import { StationsService } from './stations.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([DockingStation, DockingStationStatus]),
    ProvidersModule,
  ],
  controllers: [StationsController],
  providers: [StationsService],
})
export class StationsModule {}
