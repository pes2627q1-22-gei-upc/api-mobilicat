import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Incident } from '../../database/entities/community/incident.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { ActiveRoute } from '../../database/entities/user/active-route.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { OtpModule } from '../otp/otp.module';
import { ActiveRouteMonitor } from './active-route-monitor.service';
import { ActiveRouteOtpService } from './active-route-otp.service';
import { ActiveRouteController } from './active-route.controller';
import { ActiveRouteService } from './active-route.service';
import { AffectationDetector } from './affectation-detector.service';

/** The route a user is making now, and what affects it (US #50). */
@Module({
  imports: [
    TypeOrmModule.forFeature([ActiveRoute, Incident, Route, Stop]),
    OtpModule,
    NotificationsModule,
  ],
  controllers: [ActiveRouteController],
  providers: [
    ActiveRouteService,
    ActiveRouteMonitor,
    ActiveRouteOtpService,
    AffectationDetector,
  ],
})
export class ActiveRouteModule {}
