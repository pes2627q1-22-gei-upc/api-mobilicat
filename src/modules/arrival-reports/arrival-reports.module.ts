import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ArrivalReport } from '../../database/entities/community/arrival-report.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { StopRoute } from '../../database/entities/gtfs/stop-route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { ModerationModule } from '../moderation/moderation.module';
import { OtpModule } from '../otp/otp.module';
import { ArrivalReportsController } from './arrival-reports.controller';
import { ArrivalReportsService } from './arrival-reports.service';

/** Arrival reports of users. */
@Module({
  imports: [
    TypeOrmModule.forFeature([ArrivalReport, Route, Stop, StopRoute]),
    ModerationModule,
    OtpModule,
  ],
  controllers: [ArrivalReportsController],
  providers: [ArrivalReportsService],
})
export class ArrivalReportsModule {}
