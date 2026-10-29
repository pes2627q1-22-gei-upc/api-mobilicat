import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ApiNotImplemented } from '../../common/decorators/api-not-implemented.decorator';
import { JourneyDetailResponseDto } from './dto/journey-detail-response.dto';
import { JourneysService } from './journeys.service';

@ApiTags('journeys')
@Controller('journeys')
export class JourneysController {
  constructor(private readonly journeysService: JourneysService) {}

  // journeyId is opaque (trip + service date): it is not a UUID
  @Get(':agencyId/:journeyId')
  @ApiNotImplemented()
  @ApiOperation({
    summary: 'A dated trip and its calls',
    description:
      'Times are ISO 8601 in UTC, with realtime data where there is any.',
  })
  @ApiOkResponse({ type: JourneyDetailResponseDto })
  @ApiNotFoundResponse({
    description: 'Unknown agency or journey, or the trip does not run that day',
  })
  findOne(
    @Param('agencyId', ParseUUIDPipe) agencyId: string,
    @Param('journeyId') journeyId: string,
  ): Promise<JourneyDetailResponseDto> {
    return this.journeysService.findOne(agencyId, journeyId);
  }
}
