import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Incident } from '../../database/entities/community/incident.entity';
import { DockingStation } from '../../database/entities/gbfs/docking-station.entity';
import { Agency } from '../../database/entities/gtfs/agency.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { Trip } from '../../database/entities/gtfs/trip.entity';
import { DelaysModule } from '../delays/delays.module';
import { ApropModule } from '../aprop/aprop.module';
import { OtpModule } from '../otp/otp.module';
import { RouteCongestionService } from './route-congestion.service';
import { RouteIdsService } from './route-ids.service';
import { RoutesController } from './routes.controller';
import { RoutesService } from './routes.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Agency,
      Route,
      Stop,
      Trip,
      DockingStation,
      Incident,
    ]),
    OtpModule,
    DelaysModule,
    ApropModule,
  ],
  controllers: [RoutesController],
  providers: [RoutesService, RouteIdsService, RouteCongestionService],
  exports: [RoutesService],
})
export class RoutesModule {}
