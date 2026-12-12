import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { DelaysModule } from '../delays/delays.module';
import { OtpModule } from '../otp/otp.module';
import { ProvidersModule } from '../providers/providers.module';
import { DeparturesSummaryService } from './departures-summary.service';
import { DeparturesController } from './departures.controller';
import { DeparturesService } from './departures.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Stop, Route]),
    ProvidersModule,
    OtpModule,
    DelaysModule,
  ],
  controllers: [DeparturesController],
  providers: [DeparturesService, DeparturesSummaryService],
})
export class DeparturesModule {}
