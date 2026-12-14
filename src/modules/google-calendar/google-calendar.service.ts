import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import type { EnvironmentVariables } from '../../config/env.validation';
import { GoogleCalendarLink } from '../../database/entities/user/google-calendar-link.entity';
import { ScheduledTrip } from '../../database/entities/user/scheduled-trip.entity';
import { ConnectGoogleCalendarDto } from './dto/connect-google-calendar.dto';
import { GoogleCalendarStatusDto } from './dto/google-calendar-status.dto';
import {
  CALENDAR_SCOPE,
  GoogleApiError,
  GoogleCalendarClient,
  type GoogleGrant,
} from './google-calendar.client';
import { TokenCipher } from './helpers/token-cipher.helper';
import { eventIdOf, toGoogleEvent } from './helpers/trip-event.helper';

/**
 * Copies the scheduled trips with `syncToGoogle` to the Google Calendar of
 * their user. Only in that direction: what they change in Google stays there
 * until the trip is edited again.
 *
 * Google failing never stops a trip from being saved: it is logged, and the
 * event is written the next time the trip is edited or Google is connected.
 */
@Injectable()
export class GoogleCalendarService {
  private readonly logger = new Logger(GoogleCalendarService.name);
  /** Null without the Google credentials: the integration is off. */
  private readonly cipher: TokenCipher | null;

  constructor(
    config: ConfigService<EnvironmentVariables, true>,
    private readonly google: GoogleCalendarClient,
    @InjectRepository(GoogleCalendarLink)
    private readonly linksRepo: Repository<GoogleCalendarLink>,
    @InjectRepository(ScheduledTrip)
    private readonly tripsRepo: Repository<ScheduledTrip>,
  ) {
    const key = config.get('GOOGLE_TOKENS_KEY', { infer: true });
    this.cipher = key && google.isConfigured() ? new TokenCipher(key) : null;
  }

  async status(userId: string): Promise<GoogleCalendarStatusDto> {
    const link = this.cipher && (await this.linksRepo.findOneBy({ userId }));
    return {
      available: this.cipher !== null,
      connected: link !== null,
      account: link?.account ?? null,
    };
  }

  /** Keeps the permission and copies the trips that were waiting for it. */
  async connect(
    userId: string,
    { code, platform }: ConnectGoogleCalendarDto,
  ): Promise<GoogleCalendarStatusDto> {
    if (!this.cipher) {
      throw new ServiceUnavailableException(
        'Google Calendar is not configured',
      );
    }
    const grant = await this.exchange(code, platform);
    // The user can untick it in Google's screen
    if (!grant.scopes.includes(CALENDAR_SCOPE)) {
      throw new ForbiddenException('Calendar access was not granted');
    }
    if (!grant.refreshToken) {
      // Google only gives it when it asks the user: this makes it ask again
      await this.revoke(grant.accessToken);
      throw new BadRequestException('The Google code gives no offline access');
    }
    await this.linksRepo.save({
      userId,
      refreshToken: this.cipher.encrypt(grant.refreshToken, userId),
      account: grant.account,
      connectedAt: new Date(),
    });

    const trips = await this.tripsRepo.findBy([
      { userId, syncToGoogle: true },
      // Turned off while Google was not connected: still to be deleted
      { userId, googleEventId: Not(IsNull()) },
    ]);
    for (const trip of trips) await this.write(trip, grant.accessToken);
    return this.status(userId);
  }

  /** Stops copying. The events already in Google stay there. */
  async disconnect(userId: string): Promise<void> {
    await this.forget(userId);
    await this.tripsRepo.update(
      { userId },
      { syncToGoogle: false, googleEventId: null },
    );
  }

  /** Deletes the permission, here and in Google. */
  async forget(userId: string): Promise<void> {
    const link = await this.linksRepo.findOneBy({ userId });
    if (!link) return;
    await this.linksRepo.delete({ userId });
    if (!this.cipher) return;
    let token: string;
    try {
      token = this.cipher.decrypt(link.refreshToken, userId);
    } catch {
      // GOOGLE_TOKENS_KEY changed: nobody can use it any more
      return;
    }
    await this.revoke(token);
  }

  /**
   * Leaves the event as the trip says, after creating or editing it, and sets
   * its `googleEventId`. A failure of Google is only logged.
   */
  async sync(trip: ScheduledTrip): Promise<void> {
    if (!trip.syncToGoogle && !trip.googleEventId) return;
    const accessToken = await this.accessTokenOf(trip.userId);
    if (accessToken) await this.write(trip, accessToken);
  }

  /** Deletes the event of a deleted trip. A failure is only logged. */
  async removeEvent(trip: ScheduledTrip): Promise<void> {
    if (!trip.googleEventId) return;
    const accessToken = await this.accessTokenOf(trip.userId);
    if (!accessToken) return;
    try {
      await this.google.deleteEvent(accessToken, trip.googleEventId);
    } catch (error) {
      this.logger.warn(`Google event not deleted: ${String(error)}`);
    }
  }

  /** Ours is gone already, which is what matters: a failure is only logged. */
  private async revoke(token: string): Promise<void> {
    try {
      await this.google.revoke(token);
    } catch (error) {
      this.logger.warn(`Google permission not revoked: ${String(error)}`);
    }
  }

  private async exchange(
    code: string,
    platform: ConnectGoogleCalendarDto['platform'],
  ): Promise<GoogleGrant> {
    try {
      return await this.google.exchangeCode(code, platform);
    } catch (error) {
      if (error instanceof GoogleApiError && error.code === 'invalid_grant') {
        throw new BadRequestException('Invalid Google code');
      }
      this.logger.error(`Google code not exchanged: ${String(error)}`);
      throw new ServiceUnavailableException('Google is not available');
    }
  }

  private async write(trip: ScheduledTrip, accessToken: string): Promise<void> {
    const { scheduledTripId } = trip;
    const googleEventId = trip.syncToGoogle ? eventIdOf(trip) : null;
    try {
      if (googleEventId) {
        const event = toGoogleEvent(trip);
        await this.google.saveEvent(accessToken, googleEventId, event);
      } else if (trip.googleEventId) {
        await this.google.deleteEvent(accessToken, trip.googleEventId);
      }
    } catch (error) {
      this.logger.warn(
        `Trip ${scheduledTripId} not copied to Google: ${String(error)}`,
      );
      return;
    }
    if (trip.googleEventId === googleEventId) return;
    await this.tripsRepo.update({ scheduledTripId }, { googleEventId });
    trip.googleEventId = googleEventId;
  }

  /** Null if the user has not connected Google or it does not answer. */
  private async accessTokenOf(userId: string): Promise<string | null> {
    if (!this.cipher) return null;
    const link = await this.linksRepo.findOneBy({ userId });
    if (!link) return null;
    try {
      return await this.google.refresh(
        this.cipher.decrypt(link.refreshToken, userId),
      );
    } catch (error) {
      this.logger.warn(`No access to Google Calendar: ${String(error)}`);
      // Taken away by the user, or expired: they have to connect it again. An
      // error that is not from Google means that GOOGLE_TOKENS_KEY changed
      if (
        !(error instanceof GoogleApiError) ||
        error.code === 'invalid_grant'
      ) {
        await this.linksRepo.delete({ userId });
      }
      return null;
    }
  }
}
