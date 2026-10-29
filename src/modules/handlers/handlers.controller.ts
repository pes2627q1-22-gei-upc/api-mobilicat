import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiNotImplemented } from '../../common/decorators/api-not-implemented.decorator';
import { ApiOkGroupedResponse } from '../../common/decorators/api-ok-grouped-response.decorator';
import { HandlerResponseDto } from './dto/handler-response.dto';
import { HandlersService } from './handlers.service';

@ApiTags('handlers')
@Controller('handlers')
export class HandlersController {
  constructor(private readonly handlersService: HandlersService) {}

  @Get()
  @ApiNotImplemented()
  @ApiOperation({
    summary: 'Handlers',
    description:
      'Configured data integrations (GTFS, GTFS-RT, GBFS and REST feeds) ' +
      'with their settings, keyed by handlerId.',
  })
  @ApiOkGroupedResponse(HandlerResponseDto, { isArray: false })
  findAll(): Record<string, HandlerResponseDto> {
    return this.handlersService.findAll();
  }
}
