import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { OtpModule } from '../otp/otp.module';
import { ProvidersModule } from '../providers/providers.module';
import { DeparturesController } from './departures.controller';
import { DeparturesService } from './departures.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Stop, Route]),
    ProvidersModule,
    OtpModule,
  ],
  controllers: [DeparturesController],
  providers: [DeparturesService],
})
export class DeparturesModule {}
