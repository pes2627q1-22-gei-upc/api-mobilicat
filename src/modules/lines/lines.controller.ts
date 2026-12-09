import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ApiOkGroupedResponse } from '../../common/decorators/api-ok-grouped-response.decorator';
import { LineDetailResponseDto } from './dto/line-detail-response.dto';
import { LineGeometryResponseDto } from './dto/line-geometry-response.dto';
import { LineResponseDto } from './dto/line-response.dto';
import { LinesService } from './lines.service';

@ApiTags('lines')
@Controller('lines')
export class LinesController {
  constructor(private readonly linesService: LinesService) {}

  @Get()
  @ApiOperation({
    summary: 'Lines',
    description: 'Lines of every agency, keyed by agencyId.',
  })
  @ApiOkGroupedResponse(LineResponseDto)
  findAll(): Promise<Record<string, LineResponseDto[]>> {
    return this.linesService.findAll();
  }

  @Get(':agencyId')
  @ApiOperation({ summary: 'Lines for one agency' })
  @ApiOkResponse({ type: LineResponseDto, isArray: true })
  @ApiNotFoundResponse({ description: 'Unknown agency' })
  findByAgency(
    @Param('agencyId', ParseUUIDPipe) agencyId: string,
  ): Promise<LineResponseDto[]> {
    return this.linesService.findByAgency(agencyId);
  }

  @Get(':agencyId/:routeId')
  @ApiOperation({
    summary: 'A single line',
    description: 'The line with its stops, in order, for each direction.',
  })
  @ApiOkResponse({ type: LineDetailResponseDto })
  @ApiNotFoundResponse({ description: 'Unknown agency or line' })
  findOne(
    @Param('agencyId', ParseUUIDPipe) agencyId: string,
    @Param('routeId', ParseUUIDPipe) routeId: string,
  ): Promise<LineDetailResponseDto> {
    return this.linesService.findOne(agencyId, routeId);
  }

  @Get(':agencyId/:routeId/geometry')
  @ApiOperation({
    summary: 'Path of a line on the map',
    description:
      'The path that each direction of the line follows, as a GeoJSON ' +
      '`FeatureCollection` with one `LineString` per direction, ready to ' +
      'draw on a map. Coordinates are `[longitude, latitude]` in WGS 84.\n\n' +
      'The path comes from the route planner and is simplified (about 5 m ' +
      'of tolerance, 6 decimals) to keep the response small. When the ' +
      'planner has no path for a direction, the stops are joined in order ' +
      'and the feature has `approximate: true`.\n\n' +
      'An agency that is not in the route planner, or a line it does not ' +
      'know, gives an empty `features`.',
  })
  @ApiOkResponse({
    type: LineGeometryResponseDto,
    examples: {
      geometry: {
        summary: 'Both directions of a bus line',
        value: {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              geometry: {
                type: 'LineString',
                coordinates: [
                  [2.189542, 41.380611],
                  [2.180126, 41.386713],
                  [2.136554, 41.411702],
                ],
              },
              properties: {
                directionId: false,
                tripHeadsign: 'Av. Tibidabo',
                approximate: false,
              },
            },
            {
              type: 'Feature',
              geometry: {
                type: 'LineString',
                coordinates: [
                  [2.136554, 41.411702],
                  [2.180721, 41.387104],
                  [2.189542, 41.380611],
                ],
              },
              properties: {
                directionId: true,
                tripHeadsign: 'Barceloneta',
                approximate: false,
              },
            },
          ],
        },
      },
      unknown: {
        summary: 'Line the route planner does not know',
        value: { type: 'FeatureCollection', features: [] },
      },
    },
  })
  @ApiBadRequestResponse({
    description: '`agencyId` or `routeId` is not a UUID',
  })
  @ApiNotFoundResponse({ description: 'Unknown agency or line' })
  @ApiServiceUnavailableResponse({
    description: 'The route planner is not reachable',
  })
  findGeometry(
    @Param('agencyId', ParseUUIDPipe) agencyId: string,
    @Param('routeId', ParseUUIDPipe) routeId: string,
  ): Promise<LineGeometryResponseDto> {
    return this.linesService.findGeometry(agencyId, routeId);
  }
}
