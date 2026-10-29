import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ApiNotImplemented } from '../../common/decorators/api-not-implemented.decorator';
import { ApiOkGroupedResponse } from '../../common/decorators/api-ok-grouped-response.decorator';
import { ListTripsQueryDto } from './dto/list-trips-query.dto';
import { TripDetailResponseDto } from './dto/trip-detail-response.dto';
import { TripResponseDto } from './dto/trip-response.dto';
import { TripsService } from './trips.service';

@ApiTags('trips')
@Controller('trips')
export class TripsController {
  constructor(private readonly tripsService: TripsService) {}

  @Get()
  @ApiNotImplemented()
  @ApiOperation({
    summary: 'Trips',
    description:
      'Trips of every agency that run on one service date, keyed by agencyId.',
  })
  @ApiOkGroupedResponse(TripResponseDto)
  @ApiBadRequestResponse({ description: 'Invalid query' })
  findAll(
    @Query() query: ListTripsQueryDto,
  ): Promise<Record<string, TripResponseDto[]>> {
    return this.tripsService.findAll(query);
  }

  @Get(':agencyId')
  @ApiNotImplemented()
  @ApiOperation({ summary: 'Trips for one agency' })
  @ApiOkResponse({ type: TripResponseDto, isArray: true })
  @ApiBadRequestResponse({ description: 'Invalid query' })
  @ApiNotFoundResponse({ description: 'Unknown agency' })
  findByAgency(
    @Param('agencyId', ParseUUIDPipe) agencyId: string,
    @Query() query: ListTripsQueryDto,
  ): Promise<TripResponseDto[]> {
    return this.tripsService.findByAgency(agencyId, query);
  }

  @Get(':agencyId/:tripId')
  @ApiNotImplemented()
  @ApiOperation({
    summary: 'A single trip',
    description: 'The trip with its stop times.',
  })
  @ApiOkResponse({ type: TripDetailResponseDto })
  @ApiNotFoundResponse({ description: 'Unknown agency or trip' })
  findOne(
    @Param('agencyId', ParseUUIDPipe) agencyId: string,
    @Param('tripId', ParseUUIDPipe) tripId: string,
  ): Promise<TripDetailResponseDto> {
    return this.tripsService.findOne(agencyId, tripId);
  }
}
