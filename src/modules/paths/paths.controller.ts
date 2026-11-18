import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ApiNotImplemented } from '../../common/decorators/api-not-implemented.decorator';
import { ApiOkGroupedResponse } from '../../common/decorators/api-ok-grouped-response.decorator';
import { PathResponseDto } from './dto/path-response.dto';
import { PathsService } from './paths.service';

@ApiTags('paths')
@Controller('paths')
export class PathsController {
  constructor(private readonly pathsService: PathsService) {}

  @Get()
  @ApiNotImplemented()
  @ApiOperation({
    summary: 'Route shapes',
    description: 'Shapes of every agency, keyed by agencyId.',
  })
  @ApiOkGroupedResponse(PathResponseDto)
  findAll(): Promise<Record<string, PathResponseDto[]>> {
    return this.pathsService.findAll();
  }

  @Get(':agencyId')
  @ApiNotImplemented()
  @ApiOperation({ summary: 'Route shapes for one agency' })
  @ApiOkResponse({ type: PathResponseDto, isArray: true })
  @ApiNotFoundResponse({ description: 'Unknown agency' })
  findByAgency(
    @Param('agencyId', ParseUUIDPipe) agencyId: string,
  ): Promise<PathResponseDto[]> {
    return this.pathsService.findByAgency(agencyId);
  }

  @Get(':agencyId/:shapeId')
  @ApiNotImplemented()
  @ApiOperation({ summary: 'A single route shape' })
  @ApiOkResponse({ type: PathResponseDto })
  @ApiNotFoundResponse({ description: 'Unknown agency or shape' })
  findOne(
    @Param('agencyId', ParseUUIDPipe) agencyId: string,
    @Param('shapeId', ParseUUIDPipe) shapeId: string,
  ): Promise<PathResponseDto> {
    return this.pathsService.findOne(agencyId, shapeId);
  }
}
