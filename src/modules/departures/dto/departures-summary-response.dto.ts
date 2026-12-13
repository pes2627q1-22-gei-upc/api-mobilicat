import { ApiProperty } from '@nestjs/swagger';
import { describeEnum } from '../../../common/helpers/enum-description.helper';
import { TRoute } from '../../../database/enums';
import { SummaryStatus } from '../enums/summary-status.enum';

/** One of the next departures of a line, ready for a countdown. */
export class SummaryDepartureResponseDto {
  @ApiProperty({ description: 'For /journeys/:journeyId' })
  journeyId: string;

  @ApiProperty({ type: String, nullable: true, example: 'Canyelles' })
  headsign: string | null;

  @ApiProperty({
    type: Boolean,
    nullable: true,
    description: 'GTFS direction_id: false = 0, true = 1',
  })
  directionId: boolean | null;

  @ApiProperty({
    description: 'Best known departure time (realtime if isRealtime)',
    example: '2026-12-11T13:12:00.000Z',
  })
  departureTime: Date;

  @ApiProperty({
    type: 'integer',
    minimum: 0,
    example: 4,
    description:
      'Whole minutes from generatedAt to departureTime (0 = departing now)',
  })
  minutesRemaining: number;

  @ApiProperty({
    description:
      'true: the operator realtime feed. false: theoretical, from the ' +
      'timetable (show a warning)',
  })
  isRealtime: boolean;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    example: 2,
    description: 'Realtime minus timetable, in minutes. Null if theoretical',
  })
  delayMinutes: number | null;
}

/** A line that calls at the stop, with its next departures. */
export class SummaryLineResponseDto {
  @ApiProperty({ format: 'uuid' })
  routeId: string;

  @ApiProperty({ type: String, nullable: true, example: 'V15' })
  routeShortName: string | null;

  @ApiProperty({ type: String, nullable: true })
  routeLongName: string | null;

  @ApiProperty({ enum: TRoute, enumName: 'TRoute' })
  routeType: TRoute;

  @ApiProperty({ type: 'integer', description: 'Color as 0xRRGGBBAA' })
  routeColor: number;

  @ApiProperty({ type: 'integer', description: 'Color as 0xRRGGBBAA' })
  routeTextColor: number;

  @ApiProperty({
    type: [SummaryDepartureResponseDto],
    description: 'At most departuresPerLine, soonest first. Never empty',
  })
  departures: SummaryDepartureResponseDto[];
}

/** A stop of the dashboard with the next departures of each line. */
export class SummaryStopResponseDto {
  @ApiProperty({ format: 'uuid' })
  stopId: string;

  @ApiProperty({ format: 'uuid' })
  agencyId: string;

  @ApiProperty({ type: String, nullable: true })
  stopName: string | null;

  @ApiProperty({ type: String, nullable: true })
  stopCode: string | null;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Meters from lat and lon. Null when asked by stops',
  })
  distance: number | null;

  @ApiProperty({
    enum: SummaryStatus,
    enumName: 'SummaryStatus',
    description: describeEnum<SummaryStatus>(
      'Where the departures come from. The request never fails because an ' +
        'operator or OTP is down: the stop says so here.',
      {
        [SummaryStatus.OK]:
          'fresh: realtime where the operator has it, else timetable',
        [SummaryStatus.SCHEDULE_FALLBACK]:
          'OTP is not reachable: last known timetable, all theoretical',
        [SummaryStatus.UNAVAILABLE]: 'no data for this stop now: no lines',
      },
    ),
  })
  status: SummaryStatus;

  @ApiProperty({
    type: Date,
    nullable: true,
    description: 'When the timetable or realtime data was read from OTP',
  })
  dataUpdatedAt: Date | null;

  @ApiProperty({
    type: [SummaryLineResponseDto],
    description: 'Lines with a departure in the next 3 h, soonest first',
  })
  lines: SummaryLineResponseDto[];
}

export class DeparturesSummaryResponseDto {
  @ApiProperty({ description: 'minutesRemaining is counted from here' })
  generatedAt: Date;

  @ApiProperty({
    type: [SummaryStopResponseDto],
    description:
      'Nearest first with lat and lon, else in the order of stops. Unknown ' +
      'stop ids are left out',
  })
  stops: SummaryStopResponseDto[];
}
