import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { ActiveRoute } from '../../database/entities/user/active-route.entity';
import { ActiveRouteController } from './active-route.controller';
import { ActiveRouteService } from './active-route.service';

/** The route a user is making now, and what affects it (US #50). */
@Module({
  imports: [TypeOrmModule.forFeature([ActiveRoute, Route, Stop])],
  controllers: [ActiveRouteController],
  providers: [ActiveRouteService],
})
export class ActiveRouteModule {}
