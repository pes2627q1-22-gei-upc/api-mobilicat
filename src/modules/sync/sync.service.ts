import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import type { EnvironmentVariables } from '../../config/env.validation';
import { AgenciesSyncService } from './agencies/agencies-sync.service';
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
  ) {}

  /** Fills the tables on the first boot, in the background. */
  async onApplicationBootstrap(): Promise<void> {
    if (!this.config.get('OTP_SYNC_ENABLED', { infer: true })) return;

    if (
      (await this.agenciesSync.isEmpty()) ||
      (await this.networkSync.isEmpty())
    ) {
      void this.syncAll();
    }
  }

  @Cron('0 3,15 * * *', { name: 'otp-sync', timeZone: 'Europe/Madrid' })
  async syncAll(): Promise<void> {
    if (!this.config.get('OTP_SYNC_ENABLED', { infer: true })) return;

    // Lines and stops belong to agencies, so these go first
    await this.agenciesSync.sync();
    await this.networkSync.sync();
  }
}
