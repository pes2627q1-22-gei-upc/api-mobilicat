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
import { StationResponseDto } from './dto/station-response.dto';
import { StationsService } from './stations.service';

@ApiTags('stations')
@Controller('stations')
export class StationsController {
  constructor(private readonly stationsService: StationsService) {}

  @Get()
  @ApiOperation({
    summary: 'Bike sharing stations',
    description:
      'Docking stations of every bike sharing agency with their latest ' +
      'status, keyed by agencyId. With lat and lon, only the stations ' +
      'within radius meters, nearest first.',
  })
  @ApiOkGroupedResponse(StationResponseDto)
  @ApiBadRequestResponse({ description: 'Invalid query' })
  findAll(
    @Query() query: NearbyQueryDto,
  ): Promise<Record<string, StationResponseDto[]>> {
    return this.stationsService.findAll(query);
  }

  @Get(':agencyId')
  @ApiOperation({ summary: 'Bike sharing stations for one agency' })
  @ApiOkResponse({ type: StationResponseDto, isArray: true })
  @ApiBadRequestResponse({ description: 'Invalid query' })
  @ApiNotFoundResponse({ description: 'Unknown agency' })
  findByAgency(
    @Param('agencyId', ParseUUIDPipe) agencyId: string,
    @Query() query: NearbyQueryDto,
  ): Promise<StationResponseDto[]> {
    return this.stationsService.findByAgency(agencyId, query);
  }

  @Get(':agencyId/:stationId')
  @ApiOperation({ summary: 'A single bike sharing station' })
  @ApiOkResponse({ type: StationResponseDto })
  @ApiNotFoundResponse({ description: 'Unknown agency or station' })
  findOne(
    @Param('agencyId', ParseUUIDPipe) agencyId: string,
    @Param('stationId', ParseUUIDPipe) stationId: string,
  ): Promise<StationResponseDto> {
    return this.stationsService.findOne(agencyId, stationId);
  }
}
