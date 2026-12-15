import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import { Agency } from '../../../database/entities/gtfs/agency.entity';
import { TAgencyType } from '../../../database/enums';
import { fromOtpId } from '../../otp/otp-id.helper';
import { OtpService } from '../../otp/otp.service';

/**
 * Copies the GTFS agencies of OTP to the `agencies` table, so the API reads them
 * from the database instead of querying OTP on every request. SyncService
 * schedules it.
 */
@Injectable()
export class AgenciesSyncService {
  private readonly logger = new Logger(AgenciesSyncService.name);
  private running = false;

  constructor(
    private readonly otp: OtpService,
    @InjectRepository(Agency) private readonly agenciesRepo: Repository<Agency>,
  ) {}

  async isEmpty(): Promise<boolean> {
    return (await this.agenciesRepo.count()) === 0;
  }

  /**
   * Whether OTP has an agency that is not in the table: its graph was rebuilt
   * with a new feed. False if OTP does not answer, the scheduled run will tell.
   */
  async hasNewAgencies(): Promise<boolean> {
    try {
      const agencies = await this.otp.getAgencies();
      if (agencies.length === 0) return false;
      const known = await this.agenciesRepo.countBy({
        sourceId: In(agencies.map((agency) => agency.gtfsId)),
      });
      return known < agencies.length;
    } catch (error) {
      this.logger.warn(`Could not look for new agencies: ${String(error)}`);
      return false;
    }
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
          otpFeedId: fromOtpId(agency.gtfsId)?.feedId ?? null,
          agencyType: TAgencyType.TRANSIT,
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
        // Bike sharing agencies are not OTP agencies: BikeSharingSyncService
        where: {
          sourceId: Not(In(sourceIds)),
          agencyType: TAgencyType.TRANSIT,
        },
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
