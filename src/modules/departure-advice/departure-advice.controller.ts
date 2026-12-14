import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  RoutesBadRequestResponseDto,
  RoutesServiceUnavailableResponseDto,
} from '../routes/dto/error-response.dto';
import { DepartureAdviceService } from './departure-advice.service';
import { DepartureAdviceQueryDto } from './dto/departure-advice-query.dto';
import { DepartureAdviceListResponseDto } from './dto/departure-advice-response.dto';

@ApiTags('departure-advice')
@Controller('departure-advice')
export class DepartureAdviceController {
  constructor(
    private readonly departureAdviceService: DepartureAdviceService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'When to leave to get to a place',
    description:
      'From the current location of the user, the next vehicles to catch ' +
      'and when to leave for each one: its departure (live if the operator ' +
      'sends live data) minus the walk to the stop and a minute to spare. ' +
      'Only with public transport. Times change with the live data, so ask ' +
      'again every few minutes. Use `GET /routes` for the whole route.',
  })
  @ApiOkResponse({ type: DepartureAdviceListResponseDto })
  @ApiBadRequestResponse({
    type: RoutesBadRequestResponseDto,
    description:
      '`from` or `to` is malformed or out of range, or `limit` is out of ' +
      'range or not an integer',
  })
  @ApiServiceUnavailableResponse({
    type: RoutesServiceUnavailableResponseDto,
    description: 'The route planner is not reachable or failed to answer',
  })
  find(
    @Query() query: DepartureAdviceQueryDto,
  ): Promise<DepartureAdviceListResponseDto> {
    return this.departureAdviceService.find(query);
  }
}
