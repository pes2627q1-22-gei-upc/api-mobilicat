import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { DeparturesService } from './departures.service';
import { DepartureBoardResponseDto } from './dto/departure-board-response.dto';
import { DeparturesQueryDto } from './dto/departures-query.dto';

@ApiTags('departures')
@Controller('departures')
export class DeparturesController {
  constructor(private readonly departuresService: DeparturesService) {}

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
