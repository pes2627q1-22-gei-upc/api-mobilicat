import { Module } from '@nestjs/common';
import { TramApiService } from './tram-api.service';
import { TramRealtimeController } from './tram-realtime.controller';
import { TramRealtimeService } from './tram-realtime.service';

/**
 * Relay for TRAM, whose GTFS-RT feeds need an OAuth2 token that OTP cannot
 * renew: serves them at /gtfs-rt/tram/{tbx,tbs}/... so that OTP can apply
 * TRAM delays and alerts. The vehicles module reads them to place the trams.
 */
@Module({
  controllers: [TramRealtimeController],
  providers: [TramApiService, TramRealtimeService],
  exports: [TramRealtimeService],
})
export class TramRealtimeModule {}
