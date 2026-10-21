import { Injectable, NotImplementedException } from '@nestjs/common';
import { HandlerResponseDto } from './dto/handler-response.dto';
import { HandlerStatusResponseDto } from './dto/handler-status-response.dto';
import type { HandlerStatus } from './interfaces/handler-status.interface';

/**
 * Registry of the data integrations (HANDLERS) and their runtime status. The
 * importers and the realtime clients report every run here.
 */
@Injectable()
export class HandlersService {
  /** Keyed by handlerId. In memory: it restarts with the app. */
  private readonly statuses = new Map<string, HandlerStatus>();

  /** Configured handlers with the agencies they feed, keyed by handlerId. */
  findAll(): Record<string, HandlerResponseDto> {
    throw new NotImplementedException();
  }

  /** Status of every handler, keyed by handlerId. */
  getStatuses(): Record<string, HandlerStatusResponseDto> {
    throw new NotImplementedException();
  }

  /** True when every handler has data newer than its staleAfterSeconds. */
  isReady(): boolean {
    throw new NotImplementedException();
  }

  /** Records a successful run: the agencies loaded and the item counts. */
  reportSuccess(
    _handlerId: string,
    _agencyIds: string[],
    _counts: Record<string, number>,
  ): void {
    throw new NotImplementedException();
  }

  /** Records a failed run. The data of the previous run is kept. */
  reportFailure(_handlerId: string, _error: unknown): void {
    throw new NotImplementedException();
  }
}
