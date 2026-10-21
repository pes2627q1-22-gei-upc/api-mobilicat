import { Module } from '@nestjs/common';
import { HandlersModule } from '../handlers/handlers.module';
import { REALTIME_FEEDS } from './constants/realtime.constants';
import { RealtimeService } from './realtime.service';

/**
 * Live data of the realtime feeds. No routes of its own: vehicles, live,
 * departures and journeys read it.
 */
@Module({
  imports: [HandlersModule],
  providers: [
    RealtimeService,
    // One RealtimeFeed per realtime handler, added with the realtime clients
    { provide: REALTIME_FEEDS, useValue: [] },
  ],
  exports: [RealtimeService],
})
export class RealtimeModule {}
