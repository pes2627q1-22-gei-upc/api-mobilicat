import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ArrivalReport } from '../../database/entities/community/arrival-report.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { StopRoute } from '../../database/entities/gtfs/stop-route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { ModerationModule } from '../moderation/moderation.module';
import { OtpModule } from '../otp/otp.module';
import { ArrivalReportsFeedController } from './arrival-reports-feed.controller';
import { ArrivalReportsFeedService } from './arrival-reports-feed.service';
import { ArrivalReportsController } from './arrival-reports.controller';
import { ArrivalReportsService } from './arrival-reports.service';

/**
 * Arrival reports of users, and the GTFS-RT feed that OTP builds realtime
 * from for the agencies without official realtime.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([ArrivalReport, Route, Stop, StopRoute]),
    ModerationModule,
    OtpModule,
  ],
  controllers: [ArrivalReportsController, ArrivalReportsFeedController],
  providers: [ArrivalReportsService, ArrivalReportsFeedService],
})
export class ArrivalReportsModule {}
