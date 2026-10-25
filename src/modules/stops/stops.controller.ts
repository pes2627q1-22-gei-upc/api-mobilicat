import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ApiOkGroupedResponse } from '../../common/decorators/api-ok-grouped-response.decorator';
import { NearbyQueryDto } from '../../common/dto/nearby-query.dto';
import { StopDetailResponseDto } from './dto/stop-detail-response.dto';
import { StopResponseDto } from './dto/stop-response.dto';
import { StopsService } from './stops.service';

@ApiTags('stops')
@Controller('stops')
export class StopsController {
  constructor(private readonly stopsService: StopsService) {}

  @Get()
  @ApiOperation({
    summary: 'Stops',
    description:
      'Stops of every agency, keyed by agencyId. With lat and lon, only the ' +
      'stops within radius meters, nearest first.',
  })
  @ApiOkGroupedResponse(StopResponseDto)
  @ApiBadRequestResponse({ description: 'Invalid query' })
  findAll(
    @Query() query: NearbyQueryDto,
  ): Promise<Record<string, StopResponseDto[]>> {
    return this.stopsService.findAll(query);
  }

  @Get(':agencyId')
  @ApiOperation({ summary: 'Stops for one agency' })
  @ApiOkResponse({ type: StopResponseDto, isArray: true })
  @ApiBadRequestResponse({ description: 'Invalid query' })
  @ApiNotFoundResponse({ description: 'Unknown agency' })
  findByAgency(
    @Param('agencyId', ParseUUIDPipe) agencyId: string,
    @Query() query: NearbyQueryDto,
  ): Promise<StopResponseDto[]> {
    return this.stopsService.findByAgency(agencyId, query);
  }

  @Get(':agencyId/:stopId')
  @ApiOperation({
    summary: 'A single stop',
    description: 'The stop with the lines that call at it.',
  })
  @ApiOkResponse({ type: StopDetailResponseDto })
  @ApiNotFoundResponse({ description: 'Unknown agency or stop' })
  findOne(
    @Param('agencyId', ParseUUIDPipe) agencyId: string,
    @Param('stopId', ParseUUIDPipe) stopId: string,
  ): Promise<StopDetailResponseDto> {
    return this.stopsService.findOne(agencyId, stopId);
  }
}
