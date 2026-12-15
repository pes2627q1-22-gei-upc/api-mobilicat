import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Agency } from '../../database/entities/gtfs/agency.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { OtpModule } from '../otp/otp.module';
import { ProvidersModule } from '../providers/providers.module';
import { TramRealtimeModule } from '../tram-realtime/tram-realtime.module';
import { TramVehiclesService } from './tram-vehicles.service';
import { VehiclesController } from './vehicles.controller';
import { VehiclesService } from './vehicles.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Agency, Route, Stop]),
    OtpModule,
    ProvidersModule,
    TramRealtimeModule,
  ],
  controllers: [VehiclesController],
  providers: [VehiclesService, TramVehiclesService],
  exports: [VehiclesService],
})
export class VehiclesModule {}
