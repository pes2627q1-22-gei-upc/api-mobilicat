import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OccupancyReport } from '../../database/entities/community/occupancy-report.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { ModerationModule } from '../moderation/moderation.module';
import { OtpModule } from '../otp/otp.module';
import { OccupancyController } from './occupancy.controller';
import { OccupancyService } from './occupancy.service';

/** Occupancy reports of users, and the estimate that comes out of them. */
@Module({
  imports: [
    TypeOrmModule.forFeature([OccupancyReport, Route, Stop]),
    ModerationModule,
    OtpModule,
  ],
  controllers: [OccupancyController],
  providers: [OccupancyService],
  exports: [OccupancyService],
})
export class OccupancyModule {}
