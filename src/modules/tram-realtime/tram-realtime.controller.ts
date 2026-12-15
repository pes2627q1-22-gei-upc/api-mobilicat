import {
  Controller,
  Get,
  NotFoundException,
  Param,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { transit_realtime } from 'gtfs-realtime-bindings';
import {
  TRAM_FEED_IDS,
  type TramFeedId,
  type TramFeedKind,
} from './tram-networks';
import { TramRealtimeService } from './tram-realtime.service';

const FEED_ID_PARAM = {
  name: 'feedId',
  enum: TRAM_FEED_IDS,
  description: 'OTP feed of the network: `tbx` (Trambaix) or `tbs` (Trambesòs)',
};

/**
 * GTFS-RT feeds of TRAM, relayed for OTP to read. Under their own `tram`
 * segment so that `:feedId` never catches the other feeds of /gtfs-rt.
 */
@ApiTags('gtfs-rt')
@Controller('gtfs-rt/tram')
export class TramRealtimeController {
  constructor(private readonly tramRealtimeService: TramRealtimeService) {}

  @Get(':feedId/trip-updates.pb')
  @ApiOperation({
    summary: 'TRAM realtime as GTFS-RT TripUpdates',
    description:
      'Predicted arrivals of the trams of one network, as TRAM publishes ' +
      'them. Read by the OTP stop-time-updater of feed `tbx` or `tbs`.',
  })
  @ApiParam(FEED_ID_PARAM)
  @ApiProduces('application/x-protobuf')
  @ApiOkResponse({ description: 'A GTFS-RT FeedMessage' })
  @ApiNotFoundResponse({ description: 'Not a TRAM feed' })
  getTripUpdates(@Param('feedId') feedId: string): StreamableFile {
    return this.protobuf(toFeedId(feedId), 'trip-updates');
  }

  @Get(':feedId/trip-updates.json')
  @ApiOperation({
    summary: 'The same feed as JSON',
    description: 'For people to read while debugging.',
  })
  @ApiParam(FEED_ID_PARAM)
  @ApiNotFoundResponse({ description: 'Not a TRAM feed' })
  getTripUpdatesJson(@Param('feedId') feedId: string): Record<string, unknown> {
    return this.json(toFeedId(feedId), 'trip-updates');
  }

  @Get(':feedId/alerts.pb')
  @ApiOperation({
    summary: 'TRAM service alerts as GTFS-RT',
    description:
      'Ongoing and scheduled disruptions of one network. Read by the OTP ' +
      'real-time-alerts updater of feed `tbx` or `tbs`.',
  })
  @ApiParam(FEED_ID_PARAM)
  @ApiProduces('application/x-protobuf')
  @ApiOkResponse({ description: 'A GTFS-RT FeedMessage' })
  @ApiNotFoundResponse({ description: 'Not a TRAM feed' })
  getAlerts(@Param('feedId') feedId: string): StreamableFile {
    return this.protobuf(toFeedId(feedId), 'alerts');
  }

  @Get(':feedId/alerts.json')
  @ApiOperation({
    summary: 'The same alerts as JSON',
    description: 'For people to read while debugging.',
  })
  @ApiParam(FEED_ID_PARAM)
  @ApiNotFoundResponse({ description: 'Not a TRAM feed' })
  getAlertsJson(@Param('feedId') feedId: string): Record<string, unknown> {
    return this.json(toFeedId(feedId), 'alerts');
  }

  private protobuf(feedId: TramFeedId, kind: TramFeedKind): StreamableFile {
    return new StreamableFile(
      this.tramRealtimeService.getFeedBytes(feedId, kind),
      { type: 'application/x-protobuf' },
    );
  }

  private json(
    feedId: TramFeedId,
    kind: TramFeedKind,
  ): Record<string, unknown> {
    const feed = this.tramRealtimeService.getFeed(feedId, kind);
    return transit_realtime.FeedMessage.toObject(feed, {
      enums: String,
      longs: Number,
    });
  }
}

function toFeedId(feedId: string): TramFeedId {
  if (!(TRAM_FEED_IDS as readonly string[]).includes(feedId)) {
    throw new NotFoundException(`${feedId} is not a TRAM feed`);
  }
  return feedId as TramFeedId;
}
