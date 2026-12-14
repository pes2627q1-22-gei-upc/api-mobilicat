import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { AndroidConfig, Messaging } from 'firebase-admin/messaging';
import { In, Repository } from 'typeorm';
import { DeviceToken } from '../../database/entities/user/device-token.entity';
import { Language } from '../preferences/enums/language.enum';
import { FIREBASE_MESSAGING } from './firebase-messaging.provider';

/** Most messages Firebase takes in one call. */
const MAX_BATCH = 500;

/** Firebase says this of a token of an app that was uninstalled. */
const UNREGISTERED = 'messaging/registration-token-not-registered';

export interface PushMessage {
  title: string;
  body: string;
}

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);

  constructor(
    @InjectRepository(DeviceToken)
    private readonly devicesRepo: Repository<DeviceToken>,
    @Inject(FIREBASE_MESSAGING) private readonly messaging: Messaging | null,
  ) {
    if (!messaging) {
      this.logger.warn(
        'Push notifications are off: FIREBASE_SERVICE_ACCOUNT_BASE64 is not set',
      );
    }
  }

  /**
   * Sends a notification to every device of these users, each in their
   * language. `data` reaches the app, which uses it to open the right screen.
   * `android` sets its channel or how long it waits for an offline device.
   */
  async send(
    userIds: string[],
    messageIn: (language: Language) => PushMessage,
    data: Record<string, string>,
    android?: AndroidConfig,
  ): Promise<void> {
    if (!this.messaging || userIds.length === 0) {
      return;
    }
    const devices = await this.devicesRepo.find({
      where: { userId: In(userIds) },
      relations: { user: { settings: true } },
    });
    for (let start = 0; start < devices.length; start += MAX_BATCH) {
      const batch = devices.slice(start, start + MAX_BATCH);
      const { responses } = await this.messaging.sendEach(
        batch.map((device) => ({
          token: device.token,
          notification: messageIn(
            // Without settings, the user keeps the defaults
            (device.user.settings?.language as Language) ?? Language.CA,
          ),
          data,
          ...(android && { android }),
        })),
      );
      await this.handleFailures(
        responses.flatMap(({ error }, i) =>
          error ? [{ token: batch[i].token, code: error.code }] : [],
        ),
      );
    }
  }

  /** Forgets the devices that no longer have the app, and logs the rest. */
  private async handleFailures(
    failures: { token: string; code: string }[],
  ): Promise<void> {
    const gone = failures.filter(({ code }) => code === UNREGISTERED);
    if (gone.length > 0) {
      await this.devicesRepo.delete({
        token: In(gone.map(({ token }) => token)),
      });
    }
    for (const { code } of failures) {
      if (code !== UNREGISTERED) {
        this.logger.warn(`Push notification not sent: ${code}`);
      }
    }
  }
}
