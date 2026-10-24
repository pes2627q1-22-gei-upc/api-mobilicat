import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import type { EnvironmentVariables } from '../../../config/env.validation';
import { Agency } from '../../../database/entities/gtfs/agency.entity';
import { OtpService } from '../../otp/otp.service';

/**
 * Copies the agencies of OTP to the `agencies` table, so the API reads them
 * from the database instead of querying OTP on every request. SyncService
 * runs it every night; on startup it only runs if the table is empty.
 */
@Injectable()
export class AgenciesSyncService implements OnApplicationBootstrap {
  private readonly logger = new Logger(AgenciesSyncService.name);
  private running = false;

  constructor(
    private readonly config: ConfigService<EnvironmentVariables, true>,
    private readonly otp: OtpService,
    @InjectRepository(Agency) private readonly agenciesRepo: Repository<Agency>,
  ) {}

  /** Fills the table on the first boot, in the background. */
  async onApplicationBootstrap(): Promise<void> {
    if (!this.config.get('OTP_SYNC_ENABLED', { infer: true })) return;

    if ((await this.agenciesRepo.count()) === 0) void this.sync();
  }

  /**
   * Upserts every OTP agency by sourceId (its gtfsId). Agencies missing from
   * OTP are only reported: deleting one cascades to its lines, stops and
   * trips. Never throws, so a failed run keeps the data of the previous one.
   */
  async sync(): Promise<void> {
    if (this.running) {
      this.logger.warn('Agencies sync already running, skipping');
      return;
    }
    this.running = true;

    try {
      const agencies = await this.otp.getAgencies();
      if (agencies.length === 0) {
        this.logger.warn('OTP returned no agencies, keeping the current ones');
        return;
      }
      const sourceIds = agencies.map((agency) => agency.gtfsId);

      await this.agenciesRepo.upsert(
        agencies.map((agency) => ({
          sourceId: agency.gtfsId,
          agencyName: agency.name,
          agencyUrl: agency.url,
          agencyTimezone: agency.timezone,
          agencyPhone: agency.phone,
          agencyFareUrl: agency.fareUrl,
        })),
        { conflictPaths: ['sourceId'], skipUpdateIfNoValuesChanged: true },
      );

      const missing = await this.agenciesRepo.find({
        select: { sourceId: true },
        where: { sourceId: Not(In(sourceIds)) },
      });
      if (missing.length > 0) {
        this.logger.warn(
          `Agencies no longer in OTP (kept): ${missing
            .map((agency) => agency.sourceId)
            .join(', ')}`,
        );
      }

      this.logger.log(`Synced ${agencies.length} agencies from OTP`);
    } catch (error) {
      this.logger.error(
        'Agencies sync failed',
        error instanceof Error ? error.stack : String(error),
      );
    } finally {
      this.running = false;
    }
  }
}
