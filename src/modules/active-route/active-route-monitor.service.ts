import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThanOrEqual, Repository } from 'typeorm';
import { ActiveRoute } from '../../database/entities/user/active-route.entity';
import { PushService } from '../notifications/push.service';
import {
  CHECK_INTERVAL_MS,
  GRACE_MS,
  PUSH_CHANNEL_ID,
  PUSH_TTL_MS,
} from './active-route.constants';
import { affectationMessage } from './affectation-messages';
import { AffectationDetector } from './affectation-detector.service';
import { keysOf, newAffectations } from './helpers/notified-keys.helper';
import type { RouteAffectation } from './interfaces/active-route.interface';

/** Checks every minute what affects the active routes, and tells the users. */
@Injectable()
export class ActiveRouteMonitor {
  private readonly logger = new Logger(ActiveRouteMonitor.name);
  private running = false;

  constructor(
    @InjectRepository(ActiveRoute)
    private readonly activeRoutesRepo: Repository<ActiveRoute>,
    private readonly detector: AffectationDetector,
    private readonly push: PushService,
  ) {}

  @Interval('active-routes', CHECK_INTERVAL_MS)
  async check(): Promise<void> {
    // A slow run must not overlap with the next one
    if (this.running) return;

    this.running = true;
    try {
      await this.update(new Date());
    } catch (error) {
      this.logger.warn(`Could not check the active routes: ${String(error)}`);
    } finally {
      this.running = false;
    }
  }

  private async update(now: Date): Promise<void> {
    await this.activeRoutesRepo.delete({
      endsAt: LessThanOrEqual(new Date(now.getTime() - GRACE_MS)),
    });
    const routes = await this.activeRoutesRepo.find();
    if (routes.length === 0) return;

    for (const route of await this.detector.detect(routes, now)) {
      const { activeRouteId, stretches, affectations } = route;
      const news = newAffectations(affectations, route.notifiedKeys);
      const notifiedKeys = [
        ...new Set([...route.notifiedKeys, ...news.flatMap(keysOf)]),
      ];
      // By its id: the user may have finished it or started another meanwhile
      const { affected } = await this.activeRoutesRepo.update(
        { activeRouteId },
        { stretches, affectations, notifiedKeys },
      );
      // Saved before: missing a notification is better than repeating it
      if (affected && news.length > 0) await this.notify(route, news);
    }
  }

  /** Never throws: the other routes have to be checked too. */
  private async notify(
    { userId, activeRouteId, destinationName }: ActiveRoute,
    affectations: RouteAffectation[],
  ): Promise<void> {
    try {
      await this.push.send(
        [userId],
        (language) =>
          affectationMessage(language, destinationName, affectations),
        { type: 'ACTIVE_ROUTE_AFFECTED', activeRouteId },
        {
          priority: 'high',
          ttl: PUSH_TTL_MS,
          notification: { channelId: PUSH_CHANNEL_ID },
        },
      );
    } catch (error) {
      this.logger.error(`Active route ${activeRouteId} not notified`, error);
    }
  }
}
