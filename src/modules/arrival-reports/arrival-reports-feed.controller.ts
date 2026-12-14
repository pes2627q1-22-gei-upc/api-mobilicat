import { Controller, Get, StreamableFile } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { transit_realtime } from 'gtfs-realtime-bindings';
import { ArrivalReportsFeedService } from './arrival-reports-feed.service';

/** The only community feed for now (COMMUNITY_FEED_IDS). */
const GENERALITAT = 'generalitat';

/** GTFS-RT feeds that this API builds from the arrival reports of users. */
@ApiTags('gtfs-rt')
@Controller('gtfs-rt')
export class ArrivalReportsFeedController {
  constructor(private readonly feedService: ArrivalReportsFeedService) {}

  @Get(`${GENERALITAT}/trip-updates.pb`)
  @ApiOperation({
    summary: 'Generalitat realtime from arrival reports, as GTFS-RT',
    description:
      'Arrivals reported by users, tied to the trips of the generalitat ' +
      'timetable. Read by the OTP stop-time-updater of feed `generalitat`.',
  })
  @ApiProduces('application/x-protobuf')
  @ApiOkResponse({ description: 'A GTFS-RT FeedMessage' })
  getTripUpdates(): StreamableFile {
    const feed = this.feedService.getFeed(GENERALITAT);
    return new StreamableFile(
      transit_realtime.FeedMessage.encode(feed).finish(),
      { type: 'application/x-protobuf' },
    );
  }

  @Get(`${GENERALITAT}/trip-updates.json`)
  @ApiOperation({
    summary: 'The same feed as JSON',
    description: 'For people to read while debugging.',
  })
  getTripUpdatesJson(): Record<string, unknown> {
    const feed = this.feedService.getFeed(GENERALITAT);
    return transit_realtime.FeedMessage.toObject(feed, {
      enums: String,
      longs: Number,
    });
  }
}
