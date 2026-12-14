import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DockingStation } from '../../database/entities/gbfs/docking-station.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { FavouriteDockingStation } from '../../database/entities/user/favourite-docking-station.entity';
import { FavouriteStop } from '../../database/entities/user/favourite-stop.entity';
import { FavouriteStationsController } from './favourite-stations.controller';
import { FavouriteStationsService } from './favourite-stations.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      FavouriteStop,
      FavouriteDockingStation,
      Stop,
      DockingStation,
    ]),
  ],
  controllers: [FavouriteStationsController],
  providers: [FavouriteStationsService],
  exports: [FavouriteStationsService],
})
export class FavouriteStationsModule {}
