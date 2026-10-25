import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ApiOkGroupedResponse } from '../../common/decorators/api-ok-grouped-response.decorator';
import { VehicleResponseDto } from './dto/vehicle-response.dto';
import { VehiclesService } from './vehicles.service';

@ApiTags('vehicles')
@Controller('vehicles')
export class VehiclesController {
  constructor(private readonly vehiclesService: VehiclesService) {}

  @Get()
  @ApiOperation({
    summary: 'Live vehicles',
    description: 'Live vehicles of every agency, keyed by agencyId.',
  })
  @ApiOkGroupedResponse(VehicleResponseDto)
  findAll(): Promise<Record<string, VehicleResponseDto[]>> {
    return this.vehiclesService.findAll();
  }

  @Get(':agencyId')
  @ApiOperation({ summary: 'Live vehicles for one agency' })
  @ApiOkResponse({ type: VehicleResponseDto, isArray: true })
  @ApiNotFoundResponse({ description: 'Unknown agency' })
  findByAgency(
    @Param('agencyId', ParseUUIDPipe) agencyId: string,
  ): Promise<VehicleResponseDto[]> {
    return this.vehiclesService.findByAgency(agencyId);
  }

  // vehicleId comes from the realtime feed: it is not a UUID
  @Get(':agencyId/:vehicleId')
  @ApiOperation({ summary: 'A single live vehicle' })
  @ApiOkResponse({ type: VehicleResponseDto })
  @ApiNotFoundResponse({ description: 'Unknown agency or vehicle' })
  findOne(
    @Param('agencyId', ParseUUIDPipe) agencyId: string,
    @Param('vehicleId') vehicleId: string,
  ): Promise<VehicleResponseDto> {
    return this.vehiclesService.findOne(agencyId, vehicleId);
  }
}
