import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DeviceToken } from '../../database/entities/user/device-token.entity';
import type { TPlatform } from '../../database/enums';

/** The devices where a user gets push notifications. */
@Injectable()
export class DevicesService {
  constructor(
    @InjectRepository(DeviceToken)
    private readonly devicesRepo: Repository<DeviceToken>,
  ) {}

  /**
   * Registers a device, or refreshes it. A device belongs to the last user
   * who signed in on it, so it takes it from any other.
   */
  async register(
    userId: string,
    token: string,
    platform: TPlatform,
  ): Promise<void> {
    await this.devicesRepo.upsert(
      { token, userId, platform, lastSeenAt: new Date() },
      ['token'],
    );
  }

  /** Forgets a device of the user. Without it, it changes nothing. */
  async remove(userId: string, token: string): Promise<void> {
    await this.devicesRepo.delete({ token, userId });
  }
}
