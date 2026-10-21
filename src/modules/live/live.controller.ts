import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiOkGroupedResponse } from '../../common/decorators/api-ok-grouped-response.decorator';
import { LiveFullResponseDto } from './dto/live-full-response.dto';
import { LiveResponseDto } from './dto/live-response.dto';
import { LiveService } from './live.service';

@ApiTags('live')
@Controller('live')
export class LiveController {
  constructor(private readonly liveService: LiveService) {}

  @Get()
  @ApiOperation({
    summary: 'Live vehicles and their trips',
    description: 'Keyed by agencyId.',
  })
  @ApiOkGroupedResponse(LiveResponseDto, { isArray: false })
  getLive(): Promise<Record<string, LiveResponseDto>> {
    return this.liveService.getLive();
  }

  @Get('full')
  @ApiOperation({
    summary: 'Live vehicles, their trips and the lines and stops they use',
    description: 'Everything needed to draw the live map, keyed by agencyId.',
  })
  @ApiOkGroupedResponse(LiveFullResponseDto, { isArray: false })
  getLiveFull(): Promise<Record<string, LiveFullResponseDto>> {
    return this.liveService.getLiveFull();
  }
}
