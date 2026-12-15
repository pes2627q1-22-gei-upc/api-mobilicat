import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { transit_realtime } from 'gtfs-realtime-bindings';
import { In, Repository } from 'typeorm';
import { encodeJourneyId } from '../../common/helpers/journey-id.helper';
import { Agency } from '../../database/entities/gtfs/agency.entity';
import { Route } from '../../database/entities/gtfs/route.entity';
import { Stop } from '../../database/entities/gtfs/stop.entity';
import { toOtpId } from '../otp/otp-id.helper';
import { OtpService } from '../otp/otp.service';
import { TRAM_FEED_IDS, type TramFeedId } from '../tram-realtime/tram-networks';
import { TramRealtimeService } from '../tram-realtime/tram-realtime.service';
import { VehicleResponseDto } from './dto/vehicle-response.dto';
import {
  type EstimatedPosition,
  estimatePosition,
  type Position,
  type PredictedCall,
} from './helpers/estimate-position.helper';
import {
  toStopTracks,
  trackKey,
  type TrackPattern,
} from './helpers/stop-tracks.helper';

const TRACKS_QUERY = `
  query TramTracks($feeds: [String]) {
    routes(feeds: $feeds) {
      patterns {
        stops { gtfsId lat lon }
        patternGeometry { points }
      }
    }
  }
`;

/** The tracks only change when the OTP graph is rebuilt. */
const TRACKS_TTL_MS = 60 * 60 * 1000;

interface TracksQueryResult {
  routes: { patterns: TrackPattern[] }[];
}

type StopTracks = Map<string, Position[]>;
type TripUpdate = transit_realtime.ITripUpdate;

interface Tram {
  vehicleId: string;
  tripUpdate: TripUpdate;
  estimate: EstimatedPosition;
}

/**
 * The trams running now. TRAM publishes the predicted arrivals of each one but
 * not its position, so the position is estimated from them.
 */
@Injectable()
export class TramVehiclesService {
  private readonly logger = new Logger(TramVehiclesService.name);
  private tracks: { value: Promise<StopTracks>; expiresAt: number } | null =
    null;

  constructor(
    @InjectRepository(Route) private readonly routesRepo: Repository<Route>,
    @InjectRepository(Stop) private readonly stopsRepo: Repository<Stop>,
    private readonly otpService: OtpService,
    private readonly tramRealtime: TramRealtimeService,
  ) {}

  /** The trams of one agency; empty if it is not TRAM. Never throws. */
  async findByAgency(agency: Agency, now: Date): Promise<VehicleResponseDto[]> {
    const { otpFeedId } = agency;
    if (!isTramFeed(otpFeedId)) return [];
    const { entity } = this.tramRealtime.getFeed(otpFeedId, 'trip-updates');
    if (entity.length === 0) return [];

    try {
      const tracks = await this.getTracks();
      const trams = entity.flatMap(({ id, tripUpdate }) => {
        if (!tripUpdate) return [];
        const estimate = estimatePosition(
          toCalls(tripUpdate),
          (from, to) =>
            tracks.get(
              trackKey(toOtpId(otpFeedId, from), toOtpId(otpFeedId, to)),
            ),
          now.getTime() / 1000,
        );
        return estimate ? [{ vehicleId: id, tripUpdate, estimate }] : [];
      });
      return await this.toResponses(agency.agencyId, trams, now);
    } catch (error) {
      // The vehicles of the other operators do not depend on this
      this.logger.error(
        `Could not estimate the trams of ${otpFeedId}: ${String(error)}`,
      );
      return [];
    }
  }

  private async toResponses(
    agencyId: string,
    trams: Tram[],
    now: Date,
  ): Promise<VehicleResponseDto[]> {
    if (trams.length === 0) return [];

    const [routes, stops] = await Promise.all([
      this.routesRepo.find({
        select: { routeId: true, sourceId: true },
        where: {
          agencyId,
          sourceId: In(trams.map((tram) => tram.tripUpdate.trip.routeId ?? '')),
        },
      }),
      this.stopsRepo.find({
        select: { stopId: true, sourceId: true },
        where: {
          agencyId,
          sourceId: In(trams.map((tram) => tram.estimate.stopId)),
        },
      }),
    ]);
    const routeUuid = new Map(routes.map((r) => [r.sourceId, r.routeId]));
    const stopUuid = new Map(stops.map((s) => [s.sourceId, s.stopId]));

    return trams.map(({ vehicleId, tripUpdate: { trip }, estimate }) => {
      const tripSourceId = trip.tripId || null;
      const serviceDate = toIsoDate(trip.startDate);
      return {
        vehicleId,
        agencyId,
        label: null,
        tripId: null,
        tripSourceId,
        routeId: routeUuid.get(trip.routeId ?? '') ?? null,
        journeyId:
          tripSourceId && serviceDate
            ? encodeJourneyId(tripSourceId, serviceDate)
            : null,
        // The GTFS of TRAM has no direction_id, so nothing else gives one
        directionId: null,
        position: { type: 'Point', coordinates: estimate.position },
        bearing: estimate.bearing,
        speed: null,
        currentStopId: stopUuid.get(estimate.stopId) ?? null,
        currentStatus: estimate.status,
        estimated: true,
        updatedAt: now,
      };
    });
  }

  /** Kept for a while; after an error the next call asks again. */
  private getTracks(): Promise<StopTracks> {
    if (!this.tracks || Date.now() >= this.tracks.expiresAt) {
      const value = this.otpService
        .graphql<TracksQueryResult>(TRACKS_QUERY, { feeds: TRAM_FEED_IDS })
        .then(({ routes }) =>
          toStopTracks(routes.flatMap((route) => route.patterns)),
        );
      const tracks = { value, expiresAt: Date.now() + TRACKS_TTL_MS };
      this.tracks = tracks;
      value.catch(() => {
        if (this.tracks === tracks) this.tracks = null;
      });
    }
    return this.tracks.value;
  }
}

function isTramFeed(feedId: string | null): feedId is TramFeedId {
  return (TRAM_FEED_IDS as readonly (string | null)[]).includes(feedId);
}

function toCalls({ stopTimeUpdate }: TripUpdate): PredictedCall[] {
  return (stopTimeUpdate ?? []).map(({ stopId, arrival, departure }) => ({
    stopId: stopId ?? '',
    arrival: toSeconds(arrival),
    departure: toSeconds(departure),
  }));
}

/** A time of the feed, which is 0 when TRAM does not give it. */
function toSeconds(
  event: transit_realtime.TripUpdate.IStopTimeEvent | null | undefined,
): number | null {
  return Number(event?.time ?? 0) || null;
}

/** `20261215` → `2026-12-15` */
function toIsoDate(date: string | null | undefined): string | null {
  const parts = /^(\d{4})(\d{2})(\d{2})$/.exec(date ?? '');
  return parts ? `${parts[1]}-${parts[2]}-${parts[3]}` : null;
}
