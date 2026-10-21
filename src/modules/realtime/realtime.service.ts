import { Inject, Injectable, NotImplementedException } from '@nestjs/common';
import { HandlersService } from '../handlers/handlers.service';
import { REALTIME_FEEDS } from './constants/realtime.constants';
import type { RealtimeFeed } from './interfaces/realtime-feed.interface';
import type { RealtimeSnapshot } from './interfaces/realtime-snapshot.interface';
import type { TripUpdate } from './interfaces/trip-update.interface';
import type { VehiclePosition } from './interfaces/vehicle-position.interface';

/**
 * Latest data of the realtime feeds, kept in memory: nothing realtime is
 * stored in the database, and each fetch replaces the previous one. Polling
 * the feeds comes with the realtime clients.
 */
@Injectable()
export class RealtimeService {
  /** Vehicles keyed by agencyId. */
  private readonly vehicles = new Map<string, VehiclePosition[]>();
  /** Trip updates keyed by journeyId (trip + service date). */
  private readonly tripUpdates = new Map<string, TripUpdate>();

  constructor(
    @Inject(REALTIME_FEEDS) private readonly feeds: RealtimeFeed[],
    private readonly handlersService: HandlersService,
  ) {}

  /**
   * Replaces the data of the agencies in the snapshot and reports the run to
   * HandlersService.
   */
  ingest(_handlerId: string, _snapshot: RealtimeSnapshot): void {
    throw new NotImplementedException();
  }

  /** Live vehicles of one agency, or of every agency. */
  getVehicles(_agencyId?: string): VehiclePosition[] {
    throw new NotImplementedException();
  }

  /** Null if the vehicle is not in the latest data of its agency. */
  getVehicle(_agencyId: string, _vehicleId: string): VehiclePosition | null {
    throw new NotImplementedException();
  }

  /** Realtime changes of a dated trip; null if there are none. */
  getTripUpdate(_tripId: string, _serviceDate: string): TripUpdate | null {
    throw new NotImplementedException();
  }

  /** When realtime data of the agency last arrived; null if it never did. */
  getLastUpdate(_agencyId: string): Date | null {
    throw new NotImplementedException();
  }
}
