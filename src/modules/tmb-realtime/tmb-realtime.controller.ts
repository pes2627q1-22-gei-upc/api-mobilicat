import { Controller, Get, StreamableFile } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { transit_realtime } from 'gtfs-realtime-bindings';
import { TmbRealtimeService } from './tmb-realtime.service';

/** GTFS-RT feeds that this API produces, for OTP to read. */
@ApiTags('gtfs-rt')
@Controller('gtfs-rt')
export class TmbRealtimeController {
  constructor(private readonly tmbRealtimeService: TmbRealtimeService) {}

  @Get('tmb/trip-updates.pb')
  @ApiOperation({
    summary: 'TMB realtime as GTFS-RT TripUpdates',
    description:
      'Predicted arrivals of TMB buses and metros, tied to the trips of the ' +
      'TMB timetable. Read by the OTP stop-time-updater of feed `tmb`.',
  })
  @ApiProduces('application/x-protobuf')
  @ApiOkResponse({ description: 'A GTFS-RT FeedMessage' })
  getTripUpdates(): StreamableFile {
    const feed = this.tmbRealtimeService.getFeed();
    return new StreamableFile(
      transit_realtime.FeedMessage.encode(feed).finish(),
      { type: 'application/x-protobuf' },
    );
  }

  @Get('tmb/trip-updates.json')
  @ApiOperation({
    summary: 'The same feed as JSON',
    description: 'For people to read while debugging.',
  })
  getTripUpdatesJson(): Record<string, unknown> {
    const feed = this.tmbRealtimeService.getFeed();
    return transit_realtime.FeedMessage.toObject(feed, {
      enums: String,
      longs: Number,
    });
  }
}
