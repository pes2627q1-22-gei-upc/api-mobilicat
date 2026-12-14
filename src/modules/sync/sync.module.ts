import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DockingStation } from '../../database/entities/gbfs/docking-station.entity';
import { Agency } from '../../database/entities/gtfs/agency.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { OtpModule } from '../otp/otp.module';
import { AgenciesSyncService } from './agencies/agencies-sync.service';
import { BikeSharingSyncService } from './bike-sharing/bike-sharing-sync.service';
import { NetworkSyncService } from './network/network-sync.service';
import { SyncService } from './sync.service';

/** Scheduled jobs that copy the static data of OTP to the database. */
@Module({
  imports: [
    OtpModule,
    TypeOrmModule.forFeature([Agency, Stop, DockingStation]),
  ],
  providers: [
    SyncService,
    AgenciesSyncService,
    NetworkSyncService,
    BikeSharingSyncService,
  ],
})
export class SyncModule {}
