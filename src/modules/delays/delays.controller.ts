import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { DelayPredictionService } from './delay-prediction.service';
import { DelayQueryDto } from './dto/delay-query.dto';
import { DelayResponseDto } from './dto/delay-response.dto';

@ApiTags('delays')
@Controller('delays')
export class DelaysController {
  constructor(private readonly predictions: DelayPredictionService) {}

  @Get(':agencyId/:routeId/:stopId')
  @ApiOperation({
    summary: 'Predicted delay of a line at a stop',
    description:
      'The usual delay at that day of the week and time, from the latest ' +
      'departures. Only the agencies with realtime have a history. ' +
      '`/departures` and `/routes` already include it as `expectedDelay` in ' +
      'the departures without realtime.',
  })
  @ApiOkResponse({ type: DelayResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid id or at' })
  @ApiNotFoundResponse({
    description: 'The agency has no such line calling at the stop',
  })
  findOne(
    @Param('agencyId', ParseUUIDPipe) agencyId: string,
    @Param('routeId', ParseUUIDPipe) routeId: string,
    @Param('stopId', ParseUUIDPipe) stopId: string,
    @Query() query: DelayQueryDto,
  ): Promise<DelayResponseDto> {
    return this.predictions.findOne(
      agencyId,
      routeId,
      stopId,
      query.at ? new Date(query.at) : new Date(),
    );
  }
}
