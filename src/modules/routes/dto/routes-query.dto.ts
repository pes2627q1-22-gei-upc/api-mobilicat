import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams, Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { TimePreference } from '../../../database/enums';
import { StretchMode } from '../enums/stretch-mode.enum';
import {
  STRETCH_MODE_DESCRIPTIONS,
  TIME_PREFERENCE_DOC,
} from '../docs/enum-descriptions';
import { describeEnum } from '../../../common/helpers/enum-description.helper';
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

// Accepts `modes=WALK,BIKE` and the repeated form `modes=WALK&modes=BIKE`.
// Empty items are dropped, so `modes=` is an empty list for @ArrayNotEmpty
const toList = ({ value }: TransformFnParams): unknown => {
  if (value === undefined) return value;
  const items: unknown[] = Array.isArray(value) ? value : [value];
  return items.flatMap((item) =>
    typeof item === 'string'
      ? item
          .split(',')
          .map((s) => s.trim())
          .filter((s) => s !== '')
      : [item],
  );
};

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
