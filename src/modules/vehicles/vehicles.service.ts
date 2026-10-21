import { Injectable, NotImplementedException } from '@nestjs/common';
import { ProvidersService } from '../providers/providers.service';
import { RealtimeService } from '../realtime/realtime.service';
import { VehicleResponseDto } from './dto/vehicle-response.dto';

@Injectable()
export class VehiclesService {
  constructor(
    private readonly realtimeService: RealtimeService,
    private readonly providersService: ProvidersService,
  ) {}

  /**
   * Live vehicles of every agency with realtime data, grouped with
   * groupByAgency. Comes from memory only (RealtimeService).
   */
  findAll(): Record<string, VehicleResponseDto[]> {
    throw new NotImplementedException();
  }

  /** Live vehicles of one agency (404 if it does not exist). */
  findByAgency(_agencyId: string): Promise<VehicleResponseDto[]> {
    throw new NotImplementedException();
  }

  /** One vehicle: 404 if the agency is unknown or the vehicle is not live. */
  findOne(_agencyId: string, _vehicleId: string): Promise<VehicleResponseDto> {
    throw new NotImplementedException();
  }
}
