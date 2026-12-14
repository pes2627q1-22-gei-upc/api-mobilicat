import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TripRecord } from '../../database/entities/user/trip-record.entity';
import { UserSettings } from '../../database/entities/user/user-settings.entity';
import { TripHistoryController } from './trip-history.controller';
import { TripHistoryService } from './trip-history.service';

/** The trips each user searches and starts (US #30). */
@Module({
  imports: [TypeOrmModule.forFeature([TripRecord, UserSettings])],
  controllers: [TripHistoryController],
  providers: [TripHistoryService],
  exports: [TripHistoryService],
})
export class TripHistoryModule {}
