import { Module } from '@nestjs/common';
import { LinesModule } from '../lines/lines.module';
import { StopsModule } from '../stops/stops.module';
import { TripsModule } from '../trips/trips.module';
import { VehiclesModule } from '../vehicles/vehicles.module';
import { LiveController } from './live.controller';
import { LiveService } from './live.service';

@Module({
  imports: [VehiclesModule, TripsModule, LinesModule, StopsModule],
  controllers: [LiveController],
  providers: [LiveService],
})
export class LiveModule {}
