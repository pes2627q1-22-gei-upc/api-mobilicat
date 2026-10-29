import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ApiNotImplemented } from '../../common/decorators/api-not-implemented.decorator';
import { ApiOkGroupedResponse } from '../../common/decorators/api-ok-grouped-response.decorator';
import { LineDetailResponseDto } from './dto/line-detail-response.dto';
import { LineResponseDto } from './dto/line-response.dto';
import { LinesService } from './lines.service';

@ApiTags('lines')
@Controller('lines')
export class LinesController {
  constructor(private readonly linesService: LinesService) {}

  @Get()
  @ApiNotImplemented()
  @ApiOperation({
    summary: 'Lines',
    description: 'Lines of every agency, keyed by agencyId.',
  })
  @ApiOkGroupedResponse(LineResponseDto)
  findAll(): Promise<Record<string, LineResponseDto[]>> {
    return this.linesService.findAll();
  }

  @Get(':agencyId')
  @ApiNotImplemented()
  @ApiOperation({ summary: 'Lines for one agency' })
  @ApiOkResponse({ type: LineResponseDto, isArray: true })
  @ApiNotFoundResponse({ description: 'Unknown agency' })
  findByAgency(
    @Param('agencyId', ParseUUIDPipe) agencyId: string,
  ): Promise<LineResponseDto[]> {
    return this.linesService.findByAgency(agencyId);
  }

  @Get(':agencyId/:routeId')
  @ApiNotImplemented()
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
}
