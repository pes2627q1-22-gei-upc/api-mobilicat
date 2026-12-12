import { ApiExtraModels, ApiProperty, getSchemaPath } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { StretchMode } from '../enums/stretch-mode.enum';
import { ReliabilityResponseDto } from './reliability-response.dto';
import {
  NON_TRANSIT_MODES,
  NonTransitStretchResponseDto,
  type StretchResponseDto,
  TransitStretchResponseDto,
} from './stretch-response.dto';

/** One way to get from the origin to the destination. */
@ApiExtraModels(NonTransitStretchResponseDto, TransitStretchResponseDto)
export class RouteResponseDto {
  @Expose()
  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2026-11-12T07:31:00Z',
    description:
      'When the user leaves the origin, ISO 8601 in UTC. It is the ' +
      '`startTime` of the first stretch. With `timePreference=DEPART_AT` ' +
      'it is not before `time`',
  })
  startTime: string;

  @Expose()
  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2026-11-12T07:58:00Z',
    description:
      'When the user arrives at the destination, ISO 8601 in UTC. It is ' +
      'the `endTime` of the last stretch. With `timePreference=ARRIVE_BY` ' +
      'it is not after `time`',
  })
  endTime: string;

  @Expose()
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    example: 1620,
    description:
      'Seconds from `startTime` to `endTime`, including the waits between ' +
      'stretches. It is not the sum of the `durationSeconds` of the stretches',
  })
  durationSeconds: number;

  @Expose()
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    example: 9400,
    description:
      'Total length of the route in meters: the sum of `distanceMeters` of ' +
      'all its stretches, whatever their mode. For public transport it is ' +
      'measured along the line shape. Always at least `walkDistanceMeters`',
  })
  distanceMeters: number;

  @Expose()
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    example: 640,
    description:
      'Meters walked in the whole route: the sum of `distanceMeters` of ' +
      'its `WALK` stretches. 0 if there is none',
  })
  walkDistanceMeters: number;

  @Expose()
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    example: 1,
    description:
      'Number of times the user changes vehicle: the `PUBLIC_TRANSPORT` ' +
      'stretches minus 1, or 0 if there are none or only one',
  })
  transfers: number;

  @Expose()
  @Type(() => ReliabilityResponseDto)
  @ApiProperty({
    type: ReliabilityResponseDto,
    nullable: true,
    description:
      'How likely it is that the route goes as planned. It does not change ' +
      'the order of the routes. Null if the route has no public transport',
  })
  reliability: ReliabilityResponseDto | null;

  @Expose()
  @ApiProperty({
    type: 'array',
    minItems: 1,
    description:
      'The stretches in order, from the origin to the destination. There ' +
      'is at least one. A `CAR` or `BIKE` route has exactly one. Each item ' +
      'is a `NonTransitStretchResponseDto` (`mode` is ' +
      NON_TRANSIT_MODES.map((mode) => `\`${mode}\``).join(', ') +
      ') or a `TransitStretchResponseDto` (`mode` is ' +
      `\`${StretchMode.PUBLIC_TRANSPORT}\`, with more fields)`,
    items: {
      oneOf: [
        { $ref: getSchemaPath(NonTransitStretchResponseDto) },
        { $ref: getSchemaPath(TransitStretchResponseDto) },
      ],
      discriminator: {
        propertyName: 'mode',
        mapping: {
          ...Object.fromEntries(
            NON_TRANSIT_MODES.map((mode) => [
              mode,
              getSchemaPath(NonTransitStretchResponseDto),
            ]),
          ),
          [StretchMode.PUBLIC_TRANSPORT]: getSchemaPath(
            TransitStretchResponseDto,
          ),
        },
      },
    },
  })
  stretches: StretchResponseDto[];
}
