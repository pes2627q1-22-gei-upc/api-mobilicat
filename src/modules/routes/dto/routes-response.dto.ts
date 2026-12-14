import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { RouteResponseDto } from './route-response.dto';

/** The routes found for a request. */
export class RoutesResponseDto {
  @Expose()
  @Type(() => RouteResponseDto)
  @ApiProperty({
    type: RouteResponseDto,
    isArray: true,
    description:
      'The routes found, best first (earliest arrival with `DEPART_AT`, ' +
      'latest departure with `ARRIVE_BY`; with equal times, fewer ' +
      'transfers first, then less walking), at most `limit`. A route with ' +
      'crowded key stops counts as up to 10 minutes later only to sort it ' +
      '(see `congestionPenaltyMin`). Empty when ' +
      'there is no route: the places are not connected with the requested ' +
      '`modes` or no service runs at that time. That is a normal answer ' +
      '(200), not a 404. With a `routingPreference` other than `FASTEST`, ' +
      'fewest transfers or least walking go before that order',
  })
  routes: RouteResponseDto[];
}
