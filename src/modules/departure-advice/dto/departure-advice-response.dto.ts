import { ApiProperty, PickType } from '@nestjs/swagger';
import { PlaceResponseDto } from '../../routes/dto/place-response.dto';
import { TransitStretchResponseDto } from '../../routes/dto/stretch-response.dto';

/** When to leave to catch one vehicle, the first of a route. */
export class DepartureAdviceResponseDto extends PickType(
  TransitStretchResponseDto,
  [
    'transitMode',
    'agencyId',
    'routeId',
    'lineShortName',
    'lineLongName',
    'color',
    'textColor',
    'headsign',
    'realtime',
    'expectedDelay',
  ] as const,
) {
  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2026-12-15T07:31:00Z',
    description:
      'When the user has to leave, ISO 8601 in UTC: `departureTime` minus ' +
      '`walkSeconds` and a minute to spare. Never before `generatedAt`: when ' +
      'they are equal, the user has to leave right now',
  })
  leaveAt: string;

  @ApiProperty({
    type: 'integer',
    minimum: 0,
    example: 240,
    description:
      'Seconds to walk from `from` to the boarding stop. 0 if the user is ' +
      'already there',
  })
  walkSeconds: number;

  @ApiProperty({
    type: 'integer',
    minimum: 0,
    example: 310,
    description: 'Meters to walk from `from` to the boarding stop',
  })
  walkDistanceMeters: number;

  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2026-12-15T07:36:00Z',
    description:
      'When the vehicle leaves the boarding stop, ISO 8601 in UTC. Live ' +
      'when `realtime` is `true`',
  })
  departureTime: string;

  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2026-12-15T07:35:00Z',
    description: 'The same departure in the timetable, ISO 8601 in UTC',
  })
  scheduledDepartureTime: string;

  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2026-12-15T07:58:00Z',
    description:
      'When the user gets to `to` with this vehicle, ISO 8601 in UTC',
  })
  arrivalTime: string;

  @ApiProperty({
    type: PlaceResponseDto,
    description: 'Stop where the user gets on',
  })
  stop: PlaceResponseDto;
}

export class DepartureAdviceListResponseDto {
  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2026-12-15T07:25:00Z',
    description: 'When this was worked out, ISO 8601 in UTC',
  })
  generatedAt: string;

  @ApiProperty({
    type: DepartureAdviceResponseDto,
    isArray: true,
    description:
      'The departures the user can still catch, the first to leave for ' +
      'first. Empty when no public transport goes there now: that is a ' +
      'normal answer (200)',
  })
  departures: DepartureAdviceResponseDto[];
}
