import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DockingStation } from '../../database/entities/gbfs/docking-station.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { FavouriteRoute } from '../../database/entities/user/favourite-route.entity';
import { FavouriteRoutesController } from './favourite-routes.controller';
import { FavouriteRoutesService } from './favourite-routes.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([FavouriteRoute, Route, Stop, DockingStation]),
  ],
  controllers: [FavouriteRoutesController],
  providers: [FavouriteRoutesService],
  exports: [FavouriteRoutesService],
})
export class FavouriteRoutesModule {}
