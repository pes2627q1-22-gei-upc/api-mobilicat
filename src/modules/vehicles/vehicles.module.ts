import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Agency } from '../../database/entities/gtfs/agency.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { Trip } from '../../database/entities/gtfs/trip.entity';
import { OtpModule } from '../otp/otp.module';
import { ProvidersModule } from '../providers/providers.module';
import { VehiclesController } from './vehicles.controller';
import { VehiclesService } from './vehicles.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Agency, Trip, Route, Stop]),
    OtpModule,
    ProvidersModule,
  ],
  controllers: [VehiclesController],
  providers: [VehiclesService],
  exports: [VehiclesService],
})
export class VehiclesModule {}
