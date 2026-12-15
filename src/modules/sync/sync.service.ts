import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import type { EnvironmentVariables } from '../../config/env.validation';
import { AgenciesSyncService } from './agencies/agencies-sync.service';
import { BikeSharingSyncService } from './bike-sharing/bike-sharing-sync.service';
import { NetworkSyncService } from './network/network-sync.service';

/**
 * Copies the static data of OTP to the database twice a day. It only changes
 * when the OTP graph is rebuilt; the afternoon run makes up for a night when
 * OTP was down, and the upserts skip the rows that did not change.
 */
@Injectable()
export class SyncService implements OnApplicationBootstrap {
  constructor(
    private readonly config: ConfigService<EnvironmentVariables, true>,
    private readonly agenciesSync: AgenciesSyncService,
    private readonly networkSync: NetworkSyncService,
    private readonly bikeSharingSync: BikeSharingSyncService,
  ) {}

  /** Fills the empty tables on boot, and adds new feeds, in the background. */
  async onApplicationBootstrap(): Promise<void> {
    if (!this.config.get('OTP_SYNC_ENABLED', { infer: true })) return;

    // Each part only when its tables are empty: an empty bike sharing table
    // (OTP without GBFS feeds) must not rerun the whole transit sync
    if (
      (await this.agenciesSync.isEmpty()) ||
      (await this.networkSync.isEmpty())
    ) {
      void this.syncTransit();
    } else {
      void this.syncNewAgencies();
    }
    if (await this.bikeSharingSync.isEmpty()) {
      void this.bikeSharingSync.sync();
    }
  }

  @Cron('0 3,15 * * *', { name: 'otp-sync', timeZone: 'Europe/Madrid' })
  async syncAll(): Promise<void> {
    if (!this.config.get('OTP_SYNC_ENABLED', { infer: true })) return;

    await this.syncTransit();
    // Independent of the GTFS agencies: its own agencies and stations
    await this.bikeSharingSync.sync();
  }

  /**
   * Without this, the lines and stops of a feed just added to OTP are missing
   * until the next scheduled run, while /routes already uses them.
   */
  private async syncNewAgencies(): Promise<void> {
    if (await this.agenciesSync.hasNewAgencies()) {
      await this.syncTransit();
    }
  }

  /** Lines and stops belong to agencies, so the agencies go first. */
  private async syncTransit(): Promise<void> {
    await this.agenciesSync.sync();
    await this.networkSync.sync();
  }
}
