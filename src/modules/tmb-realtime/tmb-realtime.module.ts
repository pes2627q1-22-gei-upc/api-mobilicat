import { Module } from '@nestjs/common';
import { TmbApiService } from './tmb-api.service';
import { TmbRealtimeController } from './tmb-realtime.controller';
import { TmbRealtimeService } from './tmb-realtime.service';

/**
 * Adapter for TMB, which has no GTFS-RT feed: turns its realtime API into
 * one (/gtfs-rt/tmb/trip-updates.pb) so that OTP can apply TMB delays.
 */
@Module({
  controllers: [TmbRealtimeController],
  providers: [TmbApiService, TmbRealtimeService],
})
export class TmbRealtimeModule {}
