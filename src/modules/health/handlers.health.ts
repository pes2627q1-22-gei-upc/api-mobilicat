import { Injectable } from '@nestjs/common';
import {
  type HealthIndicatorResult,
  HealthIndicatorService,
} from '@nestjs/terminus';
import { HandlersService } from '../handlers/handlers.service';

/**
 * Reports `up` only if every data handler is ready (HandlersService.isReady),
 * with the status of each handler as details.
 */
@Injectable()
export class HandlersHealthIndicator {
  constructor(
    private readonly handlersService: HandlersService,
    private readonly healthIndicatorService: HealthIndicatorService,
  ) {}

  /** Down until HandlersService is implemented, so /health/ready answers 503. */
  isHealthy<const Key extends string>(key: Key): HealthIndicatorResult<Key> {
    return this.healthIndicatorService
      .check(key)
      .down({ message: 'Not implemented' });
  }
}
