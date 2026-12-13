import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DelayHistory } from '../../database/entities/gtfs/delay-history.entity';
import { StopRoute } from '../../database/entities/gtfs/stop-route.entity';
import { OtpModule } from '../otp/otp.module';
import { DelayCollectorService } from './delay-collector.service';
import { DelayPredictionService } from './delay-prediction.service';
import { DelayHistoryService } from './delay-history.service';
import { DelaysController } from './delays.controller';

/** History of real delays (US #33) and the delays predicted from it. */
@Module({
  imports: [TypeOrmModule.forFeature([DelayHistory, StopRoute]), OtpModule],
  controllers: [DelaysController],
  providers: [
    DelayCollectorService,
    DelayHistoryService,
    DelayPredictionService,
  ],
  exports: [DelayPredictionService],
})
export class DelaysModule {}
