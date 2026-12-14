import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  BAD_REQUEST_EXAMPLES,
  SERVICE_UNAVAILABLE_EXAMPLE,
} from './docs/routes-errors.example';
import { NO_ROUTE_EXAMPLE, ROUTES_EXAMPLE } from './docs/routes.example';
import {
  RoutesBadRequestResponseDto,
  RoutesServiceUnavailableResponseDto,
} from './dto/error-response.dto';
import { RoutesQueryDto } from './dto/routes-query.dto';
import { RoutesResponseDto } from './dto/routes-response.dto';
import { RoutesService } from './routes.service';

@ApiTags('routes')
@Controller('routes')
export class RoutesController {
  constructor(private readonly routesService: RoutesService) {}

  @Get()
  @ApiOperation({
    summary: 'Plan a route between two points',
    description:
      'Returns up to `limit` ways to get from `from` to `to`, best first. ' +
      'Each route is a list of stretches in order (walk, shared bike or ' +
      'public transport), with the times, the path to draw and, for public ' +
      'transport, the line, the stops in between and the service alerts. ' +
      'A car (`CAR`) or own bike (`BIKE`) route is door to door: a single ' +
      'stretch from `from` to `to`, offered alongside the others and never ' +
      'combined with public transport.\n\n' +
      '**Preferences** (`routingPreference`, `transitModes`, `wheelchair`) ' +
      'are optional and can be combined. They choose and sort the routes ' +
      'with public transport, walking and shared bikes. A `CAR` or `BIKE` ' +
      'route is always the same one, they only change its position.\n\n' +
      '**Times** are ISO 8601 in UTC. Stretches follow each other without ' +
      'overlapping; the gap between two of them is time spent waiting. ' +
      'Public transport times are live when the operator sends live data ' +
      '(`realtime`), and the timetable times are always given too ' +
      '(`scheduledStartTime`, `scheduledEndTime`).\n\n' +
      '**Ids** (`stopId`, `routeId`, `tripId`, `agencyId`, `stationId`) are ' +
      'the ones of the other endpoints. They are null when the route uses ' +
      'something that is not in our database.\n\n' +
      '**Arriving on time**: with `targetArrival`, each route tells if the ' +
      'user gets there by then (`arrivalEstimate`), from the live times, the ' +
      'usual delays and the time to spare at the transfers.\n\n' +
      '**No route** is a normal answer: 200 with an empty `routes`.\n\n' +
      '**Crowds**: where the user boards, changes and alights public ' +
      'transport, the response tells how crowded the stop is expected to ' +
      'be from the events nearby (`boardingCongestion`, ' +
      '`alightingCongestion`, `congestionLevel`). A crowded route is sorted ' +
      'as if it took up to 10 minutes more (`congestionPenaltyMin`); its ' +
      'times do not change. Without congestion data these fields are ' +
      'missing and the order is by time only.\n\n' +
      '**Alerts** come from the operators that publish a GTFS-Realtime ' +
      'alerts feed. An operator without one never has alerts here. Texts ' +
      'are in the language the operator publishes, they are not translated.',
  })
  @ApiOkResponse({
    type: RoutesResponseDto,
    description: 'The routes found. `routes` is empty if there are none',
    examples: {
      routes: {
        summary: 'Three routes: car, metro with a transfer, and shared bike',
        value: ROUTES_EXAMPLE,
      },
      noRoute: {
        summary: 'No route found',
        value: NO_ROUTE_EXAMPLE,
      },
    },
  })
  @ApiBadRequestResponse({
    type: RoutesBadRequestResponseDto,
    description:
      '`from` or `to` is malformed or out of range, `time` or ' +
      '`targetArrival` has no UTC offset, `timePreference`, `routingPreference` or a value of `modes` ' +
      'or `transitModes` is unknown, one of these lists is empty or repeats ' +
      'a value, `wheelchair` is not `true` or `false`, or `limit` is out of ' +
      'range or not an integer',
    examples: Object.fromEntries(
      Object.entries(BAD_REQUEST_EXAMPLES).map(([key, { summary, value }]) => [
        key,
        { summary, value },
      ]),
    ),
  })
  @ApiServiceUnavailableResponse({
    type: RoutesServiceUnavailableResponseDto,
    description: 'The route planner is not reachable or failed to answer',
    examples: {
      unavailable: {
        summary: 'The route planner did not answer',
        value: SERVICE_UNAVAILABLE_EXAMPLE,
      },
    },
  })
  plan(@Query() query: RoutesQueryDto): Promise<RoutesResponseDto> {
    return this.routesService.plan(query);
  }
}
