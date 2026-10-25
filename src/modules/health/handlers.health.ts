import { Injectable, NotImplementedException } from '@nestjs/common';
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

  isHealthy<const Key extends string>(_key: Key): HealthIndicatorResult<Key> {
    throw new NotImplementedException();
  }
}
