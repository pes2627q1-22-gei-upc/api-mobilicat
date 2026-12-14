import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams, Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { TimePreference } from '../../../database/enums';
import { AllowedTransitMode } from '../enums/allowed-transit-mode.enum';
import { RoutingPreference } from '../enums/routing-preference.enum';
import { StretchMode } from '../enums/stretch-mode.enum';
import {
  ALLOWED_TRANSIT_MODE_DESCRIPTIONS,
  ROUTING_PREFERENCE_DESCRIPTIONS,
  STRETCH_MODE_DESCRIPTIONS,
  TIME_PREFERENCE_DOC,
} from '../docs/enum-descriptions';
import { describeEnum } from '../../../common/helpers/enum-description.helper';
import { toList } from '../../../common/validation/to-list';
import {
  IsLatLon,
  type LatLon,
  toLatLon,
} from '../validators/lat-lon.validator';

// Initial limits, kept here so they are easy to change
export const ROUTES_DEFAULT_LIMIT = 3;
export const ROUTES_MAX_LIMIT = 5;
export const ROUTES_DEFAULT_MODES: readonly StretchMode[] = [
  StretchMode.WALK,
  StretchMode.PUBLIC_TRANSPORT,
];

const UTC_OFFSET_PATTERN = /(Z|[+-]\d{2}:?\d{2})$/;

// Query values arrive as strings: only "true" and "false" become booleans,
// anything else is left for @IsBoolean to reject
const toBoolean = ({ value }: TransformFnParams): unknown =>
  value === 'true' ? true : value === 'false' ? false : value;

export class RoutesQueryDto {
  @ApiProperty({
    type: String,
    example: '41.3851,2.1734',
    pattern: '^\\s*-?\\d+(\\.\\d+)?\\s*,\\s*-?\\d+(\\.\\d+)?\\s*$',
    description:
      'Starting point as `lat,lon`, in decimal degrees (WGS 84). Latitude ' +
      'from -90 to 90, longitude from -180 to 180, plain decimals (no ' +
      'exponents). Note that the ' +
      'order is latitude first, unlike GeoJSON in the responses, which is ' +
      '`[lon, lat]`. 400 if it is malformed or out of range',
  })
  @Transform(toLatLon)
  @IsLatLon()
  from: LatLon;

  @ApiProperty({
    type: String,
    example: '41.4036,2.1744',
    pattern: '^\\s*-?\\d+(\\.\\d+)?\\s*,\\s*-?\\d+(\\.\\d+)?\\s*$',
    description:
      'Destination as `lat,lon`, with the same format and limits as `from`',
  })
  @Transform(toLatLon)
  @IsLatLon()
  to: LatLon;

  @ApiPropertyOptional({
    format: 'date-time',
    example: '2026-11-12T08:30:00+01:00',
    description:
      'Reference moment, ISO 8601 with a UTC offset (`Z` or `+01:00`; send ' +
      '`+` as `%2B`). What it means depends on `timePreference`. Defaults ' +
      'to now. Public transport routes only exist for dates covered by ' +
      'the loaded timetables',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(UTC_OFFSET_PATTERN, { message: 'time must include a UTC offset' })
  time?: string;

  @ApiPropertyOptional({
    enum: TimePreference,
    enumName: 'TimePreference',
    default: TimePreference.DEPART_AT,
    description: TIME_PREFERENCE_DOC,
  })
  @IsOptional()
  @IsEnum(TimePreference)
  timePreference: TimePreference = TimePreference.DEPART_AT;

  @ApiPropertyOptional({
    format: 'date-time',
    example: '2026-11-12T09:00:00+01:00',
    description:
      'When the user wants to be at the destination, in the same format as ' +
      '`time`. Each route then says if it gets there on time ' +
      '(`arrivalEstimate`). It never changes which routes are found nor ' +
      'their order: to know if the user arrives on time leaving now, send ' +
      'only this one, without `time` or `timePreference`',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(UTC_OFFSET_PATTERN, {
    message: 'targetArrival must include a UTC offset',
  })
  targetArrival?: string;

  @ApiPropertyOptional({
    enum: StretchMode,
    enumName: 'StretchMode',
    isArray: true,
    default: ROUTES_DEFAULT_MODES,
    example: 'WALK,PUBLIC_TRANSPORT,BIKE_SHARE',
    description: describeEnum(
      'Means of transport the routes may use, as a comma separated list ' +
        '(`modes=WALK,BIKE_SHARE`) or repeating the parameter. Without ' +
        '`PUBLIC_TRANSPORT` no line is used. `CAR` and `BIKE` each add a ' +
        'door to door route of their own. 400 for an unknown or repeated ' +
        'value or an empty list.',
      STRETCH_MODE_DESCRIPTIONS,
    ),
  })
  @Transform(toList)
  @ArrayNotEmpty()
  @ArrayUnique({ message: 'modes must not repeat a value' })
  @IsEnum(StretchMode, { each: true })
  modes: StretchMode[] = [...ROUTES_DEFAULT_MODES];

  @ApiPropertyOptional({
    enum: RoutingPreference,
    enumName: 'RoutingPreference',
    default: RoutingPreference.FASTEST,
    description: describeEnum(
      'What matters most when choosing and sorting the routes. With equal ' +
        'values the order is the one of `FASTEST`. Other than `FASTEST`, a ' +
        'route that leaves later (up to about an hour and a half) can go ' +
        'first.\n\n' +
        'The `CAR` and `BIKE` routes are found as usual and sorted with the ' +
        'others. They have no transfers and no walking, so they go before ' +
        'most routes with `FEWEST_TRANSFERS` and before all of them with ' +
        '`LESS_WALKING`, and they count for `limit`.',
      ROUTING_PREFERENCE_DESCRIPTIONS,
    ),
  })
  @IsOptional()
  @IsEnum(RoutingPreference)
  routingPreference: RoutingPreference = RoutingPreference.FASTEST;

  @ApiPropertyOptional({
    enum: AllowedTransitMode,
    enumName: 'AllowedTransitMode',
    isArray: true,
    example: 'SUBWAY,RAIL',
    description: describeEnum(
      'Kinds of public transport the routes may use, as a comma separated ' +
        'list (`transitModes=SUBWAY,RAIL`) or repeating the parameter. All ' +
        'of them if it is missing. A route uses no line of another kind, ' +
        'but it does not have to use every kind in the list. When these ' +
        'kinds do not connect the places, only the routes without public ' +
        'transport are left (a long walk, for example), or none.\n\n' +
        'It only narrows `PUBLIC_TRANSPORT`: it changes nothing if `modes` ' +
        'does not include it, and never the `WALK`, `BIKE_SHARE`, `CAR` ' +
        'and `BIKE` routes. 400 for an unknown or repeated value or an ' +
        'empty list.',
      ALLOWED_TRANSIT_MODE_DESCRIPTIONS,
    ),
  })
  @IsOptional()
  @Transform(toList)
  @ArrayNotEmpty()
  @ArrayUnique({ message: 'transitModes must not repeat a value' })
  @IsEnum(AllowedTransitMode, { each: true })
  transitModes?: AllowedTransitMode[];

  @ApiPropertyOptional({
    type: Boolean,
    default: false,
    description:
      '`true` to ask only for wheelchair accessible public transport: every ' +
      'trip, and every stop where the user gets on or off, is marked as ' +
      'accessible in the timetables of its operator. Only `true` and ' +
      '`false` are valid.\n\n' +
      '**Without accessibility data** a trip or a stop counts as not ' +
      'accessible, so it is never used. Operators that do not publish the ' +
      'data disappear from the routes even if their vehicles are adapted ' +
      '(at the moment FGC and the interurban buses of the Generalitat), and ' +
      'so do many bus stops of other operators. There may be fewer routes, ' +
      'only a long walk, or none.\n\n' +
      '**Walking** parts avoid stairs, steep slopes and paths marked as not ' +
      'accessible when there is another way, but this is not guaranteed. ' +
      'They may be longer than without this parameter.\n\n' +
      'It changes nothing in the `CAR` and `BIKE` routes, which use the ' +
      "user's own vehicle. With `BIKE_SHARE` it applies to the walking " +
      'parts and the public transport, not to the bike itself. The ' +
      'response does not say how accessible each stretch is',
  })
  @Transform(toBoolean)
  @IsBoolean()
  wheelchair: boolean = false;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: ROUTES_MAX_LIMIT,
    default: ROUTES_DEFAULT_LIMIT,
    description:
      'Most routes to return, counting the `CAR` and `BIKE` routes too. ' +
      'Fewer may come back, or none, if there are fewer different options',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(ROUTES_MAX_LIMIT)
  limit: number = ROUTES_DEFAULT_LIMIT;
}
