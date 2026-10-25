import { Injectable, NotImplementedException } from '@nestjs/common';
import { LinesService } from '../lines/lines.service';
import { StopsService } from '../stops/stops.service';
import { TripsService } from '../trips/trips.service';
import { VehiclesService } from '../vehicles/vehicles.service';
import { LiveFullResponseDto } from './dto/live-full-response.dto';
import { LiveResponseDto } from './dto/live-response.dto';

@Injectable()
export class LiveService {
  constructor(
    private readonly vehiclesService: VehiclesService,
    private readonly tripsService: TripsService,
    private readonly linesService: LinesService,
    private readonly stopsService: StopsService,
  ) {}

  /** Per agency: the live vehicles and the trips they are running. */
  getLive(): Promise<Record<string, LiveResponseDto>> {
    throw new NotImplementedException();
  }

  /**
   * Same as getLive, plus the lines of those trips and the stops of the
   * vehicles, so that a client can draw the map with a single request.
   */
  getLiveFull(): Promise<Record<string, LiveFullResponseDto>> {
    throw new NotImplementedException();
  }
}
