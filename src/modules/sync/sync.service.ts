import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import type { EnvironmentVariables } from '../../config/env.validation';
import { AgenciesSyncService } from './agencies/agencies-sync.service';

/** Nightly job that copies the static data of OTP to the database. */
@Injectable()
export class SyncService {
  constructor(
    private readonly config: ConfigService<EnvironmentVariables, true>,
    private readonly agenciesSync: AgenciesSyncService,
  ) {}

  @Cron('0 3 * * *', { name: 'otp-sync', timeZone: 'Europe/Madrid' })
  async syncAll(): Promise<void> {
    if (!this.config.get('OTP_SYNC_ENABLED', { infer: true })) return;

    await this.agenciesSync.sync();
  }
}
