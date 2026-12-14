import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { DeparturesSummaryService } from './departures-summary.service';
import { DeparturesService } from './departures.service';
import { DepartureBoardResponseDto } from './dto/departure-board-response.dto';
import { DeparturesQueryDto } from './dto/departures-query.dto';
import { DeparturesSummaryQueryDto } from './dto/departures-summary-query.dto';
import { DeparturesSummaryResponseDto } from './dto/departures-summary-response.dto';

@ApiTags('departures')
@Controller('departures')
export class DeparturesController {
  constructor(
    private readonly departuresService: DeparturesService,
    private readonly departuresSummaryService: DeparturesSummaryService,
  ) {}

  @Get('summary')
  @ApiOperation({
    summary: 'Next departures per line at a few stops (dashboard)',
    description:
      'For the dashboard: the stops nearest to lat and lon, or the given ' +
      'stops (e.g. the favourites), each with the next departuresPerLine ' +
      'departures of every line and the minutes left. isRealtime tells ' +
      'live times apart from theoretical ones. Answers are cached for 20 s. ' +
      'If an operator or OTP is down the request still succeeds: the times ' +
      'come from the timetable and each stop says so in status.',
  })
  @ApiOkResponse({ type: DeparturesSummaryResponseDto })
  @ApiBadRequestResponse({
    description: 'Invalid query, or neither or both of lat/lon and stops',
  })
  getSummary(
    @Query() query: DeparturesSummaryQueryDto,
  ): Promise<DeparturesSummaryResponseDto> {
    return this.departuresSummaryService.getSummary(query);
  }

  @Get(':agencyId/:stopId')
  @ApiOperation({
    summary: 'Upcoming departures at a stop',
    description:
      'A bounded board across lines and directions, including trips ' +
      'without a live vehicle. Times are ISO 8601 in UTC. Keep the filters ' +
      'unchanged when following nextCursor. coverage tells "no service" ' +
      'apart from missing data.',
  })
  @ApiOkResponse({ type: DepartureBoardResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid query or cursor' })
  @ApiNotFoundResponse({ description: 'Unknown agency or stop' })
  getBoard(
    @Param('agencyId', ParseUUIDPipe) agencyId: string,
    @Param('stopId', ParseUUIDPipe) stopId: string,
    @Query() query: DeparturesQueryDto,
  ): Promise<DepartureBoardResponseDto> {
    return this.departuresService.getBoard(agencyId, stopId, query);
  }
}
