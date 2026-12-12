import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DockingStation } from '../../database/entities/gbfs/docking-station.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { FavouriteLocation } from '../../database/entities/user/favourite-location.entity';
import { FavouriteStationsController } from './favourite-stations.controller';
import { FavouriteStationsService } from './favourite-stations.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([FavouriteLocation, Stop, DockingStation]),
  ],
  controllers: [FavouriteStationsController],
  providers: [FavouriteStationsService],
  exports: [FavouriteStationsService],
})
export class FavouriteStationsModule {}
