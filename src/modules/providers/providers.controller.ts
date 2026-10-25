import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiOkGroupedResponse } from '../../common/decorators/api-ok-grouped-response.decorator';
import { ProviderResponseDto } from './dto/provider-response.dto';
import { ProvidersService } from './providers.service';

@ApiTags('providers')
@Controller('providers')
export class ProvidersController {
  constructor(private readonly providersService: ProvidersService) {}

  @Get()
  @ApiOperation({
    summary: 'Providers',
    description:
      'Every agency (transit operator or bike sharing system), keyed by ' +
      'agencyId.',
  })
  @ApiOkGroupedResponse(ProviderResponseDto, { isArray: false })
  findAll(): Promise<Record<string, ProviderResponseDto>> {
    return this.providersService.findAll();
  }

  @Get(':agencyId')
  @ApiOperation({
    summary: 'Provider by ID',
    description: 'The agency with the specified ID.',
  })
  @ApiOkGroupedResponse(ProviderResponseDto, { isArray: false })
  findOne(
    @Param('agencyId', ParseUUIDPipe) agencyId: string,
  ): Promise<ProviderResponseDto> {
    return this.providersService.findOneOrFail(agencyId);
  }
}
