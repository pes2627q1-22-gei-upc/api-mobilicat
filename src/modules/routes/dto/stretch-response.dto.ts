import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { GeoLineStringDto } from '../../../common/dto/geo-line-string.dto';
import { TRoute } from '../../../database/enums';
import { describeEnum } from '../../../common/helpers/enum-description.helper';
import {
  STRETCH_MODE_DESCRIPTIONS,
  TRANSIT_MODE_DOC,
} from '../docs/enum-descriptions';
import { ExpectedDelayResponseDto } from '../../delays/dto/expected-delay-response.dto';
import { StretchMode } from '../enums/stretch-mode.enum';
import { AlertResponseDto } from './alert-response.dto';
import { CongestionResponseDto } from './congestion-response.dto';
import { IntermediateStopResponseDto } from './intermediate-stop-response.dto';
import { PlaceResponseDto } from './place-response.dto';

type NonTransitMode = Exclude<StretchMode, StretchMode.PUBLIC_TRANSPORT>;

export const NON_TRANSIT_MODES: NonTransitMode[] = [
  StretchMode.WALK,
  StretchMode.BIKE,
  StretchMode.BIKE_SHARE,
  StretchMode.CAR,
];

/** Fields of every stretch, whatever its mode. */
abstract class StretchBaseResponseDto {
  @Expose()
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    example: 0,
    description:
      'Position of the stretch in the route, starting at 0 and growing by 1',
  })
  sequence: number;

  @Expose()
  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2026-11-12T07:31:00Z',
    description:
      'When the user starts the stretch, ISO 8601 in UTC. For public ' +
      'transport it is the departure of the vehicle at the boarding stop, ' +
      'live when `realtime` is `true` (see `scheduledStartTime`). ' +
      'The wait between two stretches is the gap between the `endTime` of ' +
      'the first and the `startTime` of the next. Stretches never overlap',
  })
  startTime: string;

  @Expose()
  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2026-11-12T07:35:00Z',
    description:
      'When the user ends the stretch, ISO 8601 in UTC. For public ' +
      'transport it is the arrival of the vehicle at the alighting stop, ' +
      'live when `realtime` is `true` (see `scheduledEndTime`). Never ' +
      'before `startTime`',
  })
  endTime: string;

  @Expose()
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    example: 240,
    description:
      'Seconds from `startTime` to `endTime`. Does not include the wait ' +
      'before the stretch',
  })
  durationSeconds: number;

  @Expose()
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    example: 310,
    description:
      'Length of the stretch in meters, measured along its `geometry`',
  })
  distanceMeters: number;

  @Expose()
  @Type(() => PlaceResponseDto)
  @ApiProperty({
    type: PlaceResponseDto,
    description:
      'Where the stretch starts. It is the `to` of the previous stretch, ' +
      'or the point sent as `from` for the first one',
  })
  from: PlaceResponseDto;

  @Expose()
  @Type(() => PlaceResponseDto)
  @ApiProperty({
    type: PlaceResponseDto,
    description:
      'Where the stretch ends. It is the `from` of the next stretch, or ' +
      'the point sent as `to` for the last one',
  })
  to: PlaceResponseDto;

  @Expose()
  @Type(() => GeoLineStringDto)
  @ApiProperty({
    type: GeoLineStringDto,
    description:
      'Path to draw on a map, in order from `from` to `to`, as GeoJSON ' +
      '`[longitude, latitude]` positions. Walking, bike and car follow the ' +
      'street network; public transport follows the line shape between ' +
      'the two stops',
  })
  geometry: GeoLineStringDto;
}

/** A stretch on foot, by bike (own or shared) or by car. */
export class NonTransitStretchResponseDto extends StretchBaseResponseDto {
  @Expose()
  @ApiProperty({
    enum: NON_TRANSIT_MODES,
    enumName: 'NonTransitStretchMode',
    description: describeEnum(
      'Means of transport of the stretch. Any other mode is a ' +
        '`PUBLIC_TRANSPORT` stretch, which has more fields.',
      {
        [StretchMode.WALK]: STRETCH_MODE_DESCRIPTIONS.WALK,
        [StretchMode.BIKE]: STRETCH_MODE_DESCRIPTIONS.BIKE,
        [StretchMode.BIKE_SHARE]: STRETCH_MODE_DESCRIPTIONS.BIKE_SHARE,
        [StretchMode.CAR]: STRETCH_MODE_DESCRIPTIONS.CAR,
      },
    ),
  })
  mode: NonTransitMode;
}

/** A stretch on a vehicle of a public transport line. */
export class TransitStretchResponseDto extends StretchBaseResponseDto {
  @Expose()
  @ApiProperty({
    enum: [StretchMode.PUBLIC_TRANSPORT],
    enumName: 'TransitStretchMode',
    description: STRETCH_MODE_DESCRIPTIONS.PUBLIC_TRANSPORT,
  })
  mode: StretchMode.PUBLIC_TRANSPORT;

  @Expose()
  @ApiProperty({
    enum: TRoute,
    enumName: 'TRoute',
    description: TRANSIT_MODE_DOC,
  })
  transitMode: TRoute;

  @Expose()
  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'Id of the agency in `/providers` that runs the line. Null if the ' +
      'agency is not in our database',
  })
  agencyId: string | null;

  @Expose()
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'TMB',
    description:
      'Name of the agency that runs the line (`agency_name`), ready to ' +
      'show, so the client does not need `/providers` just for it. Null ' +
      'if the feed has none',
  })
  agencyName: string | null;

  @Expose()
  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'Id of the line, to use with `/lines/:agencyId/:routeId`. Null if ' +
      'the line is not in our database',
  })
  routeId: string | null;

  @Expose()
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'L3',
    description:
      'Short name of the line, as printed on signs (`route_short_name`). ' +
      'Null if the line only has a long name (see `lineLongName`)',
  })
  lineShortName: string | null;

  @Expose()
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Zona Universitària - Trinitat Nova',
    description:
      'Full name of the line (`route_long_name`), usually its two ends. ' +
      'Null if the feed has none. Some lines have only a short or only a ' +
      'long name, so show whichever is not null',
  })
  lineLongName: string | null;

  @Expose()
  @ApiProperty({
    type: String,
    nullable: true,
    pattern: '^#[0-9A-F]{6}$',
    example: '#1CA64D',
    description:
      'Background color of the line, hex with `#` and upper case. Null if ' +
      'the feed has none; draw it with a neutral color',
  })
  color: string | null;

  @Expose()
  @ApiProperty({
    type: String,
    nullable: true,
    pattern: '^#[0-9A-F]{6}$',
    example: '#FFFFFF',
    description:
      'Color of the text over `color`, hex with `#` and upper case. Null ' +
      'if the feed has none',
  })
  textColor: string | null;

  @Expose()
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Zona Universitària',
    description:
      'Direction shown on the vehicle. The stop headsign when the trip ' +
      'has one at the boarding stop, else the trip headsign. Null if the ' +
      'feed has neither',
  })
  headsign: string | null;

  @Expose()
  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'Id of the trip, to use with `/trips/:agencyId/:tripId`. Null if the ' +
      'trip is not in our database (then `journeyId` is null too)',
  })
  tripId: string | null;

  @Expose()
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'VFJJUF8xMjN8MjAyNi0xMS0xMg',
    description:
      'Opaque id of the trip on its service date, to use with ' +
      '`/journeys/:agencyId/:journeyId`. Null when `tripId` is null',
  })
  journeyId: string | null;

  @Expose()
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    example: 4,
    description:
      'GTFS `stop_sequence` of the boarding stop in the trip. Less than ' +
      '`toStopSequence`',
  })
  fromStopSequence: number;

  @Expose()
  @ApiProperty({
    type: 'integer',
    minimum: 1,
    example: 9,
    description:
      'GTFS `stop_sequence` of the alighting stop in the trip. Greater ' +
      'than `fromStopSequence`',
  })
  toStopSequence: number;

  @Expose()
  @ApiProperty({
    type: 'integer',
    minimum: 1,
    example: 5,
    description:
      'Stops the vehicle calls at from the boarding stop (not counted) to ' +
      'the alighting stop (counted). It is the length of ' +
      '`intermediateStops` plus 1',
  })
  numStops: number;

  @Expose()
  @ApiProperty({
    type: Boolean,
    description:
      '`true`: `startTime` and `endTime` come from live predictions of the ' +
      'operator. `false`: they are the scheduled times (equal to ' +
      '`scheduledStartTime` and `scheduledEndTime`), either because the ' +
      'operator sends no live data or because the trip is not tracked yet',
  })
  realtime: boolean;

  @Expose()
  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2026-11-12T07:36:30Z',
    description:
      'Departure from the boarding stop in the timetable, ISO 8601 in UTC. ' +
      'Equal to `startTime` when `realtime` is `false`. Otherwise ' +
      '`startTime` minus this is the delay (negative when the vehicle is ' +
      'early)',
  })
  scheduledStartTime: string;

  @Expose()
  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2026-11-12T07:42:30Z',
    description:
      'Arrival at the alighting stop in the timetable, ISO 8601 in UTC. ' +
      'Equal to `endTime` when `realtime` is `false`. Otherwise `endTime` ' +
      'minus this is the delay (negative when the vehicle is early)',
  })
  scheduledEndTime: string;

  @Expose()
  @Type(() => ExpectedDelayResponseDto)
  @ApiProperty({
    type: ExpectedDelayResponseDto,
    nullable: true,
    description:
      'Usual delay of the line at the boarding stop, only for stretches ' +
      'without realtime. Null when there are too few past departures to tell. ' +
      'The times do not include it',
  })
  expectedDelay: ExpectedDelayResponseDto | null;

  @Expose()
  @Type(() => IntermediateStopResponseDto)
  @ApiProperty({
    type: IntermediateStopResponseDto,
    isArray: true,
    description:
      'Stops between the boarding and the alighting stop, in order, both ' +
      'excluded. Has no times. Empty when the vehicle goes from the ' +
      'boarding stop to the alighting stop with no stop in between',
  })
  intermediateStops: IntermediateStopResponseDto[];

  @Expose()
  @Type(() => AlertResponseDto)
  @ApiProperty({
    type: AlertResponseDto,
    isArray: true,
    description:
      'Alerts that affect this stretch, active at the time of the ' +
      'stretch: the ones about its line, its agency, its trip, or any stop ' +
      'from the boarding to the alighting stop (or their station), also ' +
      'stops the vehicle only passes through. An alert that affects ' +
      'several stretches appears in full in each of them; `id` tells that ' +
      'it is the same one. Empty when there are none (also when the ' +
      'operator publishes no alerts). Walking, bike and car stretches ' +
      'have no alerts',
  })
  alerts: AlertResponseDto[];

  @Expose()
  @Type(() => CongestionResponseDto)
  @ApiProperty({
    type: CongestionResponseDto,
    required: false,
    description:
      'Expected crowd around the boarding stop (`from`). Only on the first ' +
      'public transport stretch of the route and after a transfer (then it ' +
      'is the same as the `alightingCongestion` of the previous public ' +
      'transport stretch, the transfer counts as one place). Missing when ' +
      'there is no congestion data',
  })
  boardingCongestion?: CongestionResponseDto;

  @Expose()
  @Type(() => CongestionResponseDto)
  @ApiProperty({
    type: CongestionResponseDto,
    required: false,
    description:
      'Expected crowd around the alighting stop (`to`). Only on the last ' +
      'public transport stretch of the route and before a transfer. ' +
      'Missing when there is no congestion data',
  })
  alightingCongestion?: CongestionResponseDto;
}

/** Any stretch of a route; `mode` says which one. */
export type StretchResponseDto =
  NonTransitStretchResponseDto | TransitStretchResponseDto;
