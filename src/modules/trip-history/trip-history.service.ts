import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { TripRecord } from '../../database/entities/user/trip-record.entity';
import { UserSettings } from '../../database/entities/user/user-settings.entity';
import { TFrequentPlace } from '../../database/enums';
import type { RecordTripDto } from './dto/record-trip.dto';
import {
  DAY_MS,
  MAX_FUTURE_MS,
  MAX_PAST_MS,
  TRIP_HISTORY_DAYS,
} from './trip-history.constants';

/** The trips each user searches and starts (US #30). */
@Injectable()
export class TripHistoryService {
  private readonly logger = new Logger(TripHistoryService.name);

  constructor(
    @InjectRepository(TripRecord)
    private readonly recordsRepo: Repository<TripRecord>,
    @InjectRepository(UserSettings)
    private readonly settingsRepo: Repository<UserSettings>,
  ) {}

  async record(userId: string, dto: RecordTripDto): Promise<void> {
    const plannedAt = new Date(dto.time);
    const ahead = plannedAt.getTime() - Date.now();
    if (ahead < -MAX_PAST_MS || ahead > MAX_FUTURE_MS) {
      throw new BadRequestException(
        'time must be from 24 h ago to 60 days from now',
      );
    }
    if (!(await this.isAllowed(userId))) return;

    const { origin, destination } = dto;
    await this.recordsRepo.insert({
      userId,
      kind: dto.kind,
      originName: origin.name,
      originLat: origin.lat,
      originLon: origin.lon,
      destinationName: destination.name,
      destinationType: destination.type ?? TFrequentPlace.CUSTOM,
      destinationLat: destination.lat,
      destinationLon: destination.lon,
      timeMode: dto.timeMode,
      plannedAt,
    });
  }

  /** Whether the user has the recommendations on, as they are by default. */
  async isAllowed(userId: string): Promise<boolean> {
    const settings = await this.settingsRepo.findOne({
      select: { userId: true, recommendationsEnabled: true },
      where: { userId },
    });
    return settings?.recommendationsEnabled ?? true;
  }

  /** The newest first; only the latest `limit` if there is one. */
  findAll(userId: string, limit?: number): Promise<TripRecord[]> {
    return this.recordsRepo.find({
      where: { userId },
      order: { plannedAt: 'DESC' },
      take: limit,
    });
  }

  @Cron('30 4 * * *', { name: 'trip-history', timeZone: 'Europe/Madrid' })
  async deleteOld(): Promise<void> {
    try {
      await this.recordsRepo.delete({
        plannedAt: LessThan(new Date(Date.now() - TRIP_HISTORY_DAYS * DAY_MS)),
      });
    } catch (error) {
      this.logger.warn(`Could not delete the old trips: ${String(error)}`);
    }
  }
}
