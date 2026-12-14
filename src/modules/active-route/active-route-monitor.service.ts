import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThanOrEqual, Repository } from 'typeorm';
import { ActiveRoute } from '../../database/entities/user/active-route.entity';
import { CHECK_INTERVAL_MS, GRACE_MS } from './active-route.constants';
import { AffectationDetector } from './affectation-detector.service';

/** Checks every minute what affects the active routes. */
@Injectable()
export class ActiveRouteMonitor {
  private readonly logger = new Logger(ActiveRouteMonitor.name);
  private running = false;

  constructor(
    @InjectRepository(ActiveRoute)
    private readonly activeRoutesRepo: Repository<ActiveRoute>,
    private readonly detector: AffectationDetector,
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
      // By its id: the user may have finished it or started another meanwhile
      await this.activeRoutesRepo.update(
        { activeRouteId },
        { stretches, affectations },
      );
    }
  }
}
