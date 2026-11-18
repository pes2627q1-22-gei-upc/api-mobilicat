import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiNotImplemented } from '../../common/decorators/api-not-implemented.decorator';
import { DiscoveryResponseDto } from './dto/discovery-response.dto';
import { StatusResponseDto } from './dto/status-response.dto';
import { SystemService } from './system.service';

@ApiTags('system')
@Controller()
export class SystemController {
  constructor(private readonly systemService: SystemService) {}

  // Must stay public once authentication is added, like /health: clients use
  // it to find the API before they have credentials.
  @Get()
  @ApiNotImplemented()
  @ApiOperation({
    summary: 'API discovery',
    description: 'Identity of the API and its entry points.',
  })
  @ApiOkResponse({ type: DiscoveryResponseDto })
  getDiscovery(): DiscoveryResponseDto {
    return this.systemService.getDiscovery();
  }

  @Get('status')
  @ApiNotImplemented()
  @ApiOperation({
    summary: 'Handler status',
    description: 'Status of every data integration, keyed by handlerId.',
  })
  @ApiOkResponse({ type: StatusResponseDto })
  getStatus(): StatusResponseDto {
    return this.systemService.getStatus();
  }
}
