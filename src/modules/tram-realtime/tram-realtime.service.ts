import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { transit_realtime } from 'gtfs-realtime-bindings';
import { TramApiService } from './tram-api.service';
import {
  TRAM_NETWORKS,
  type TramFeedId,
  type TramFeedKind,
} from './tram-networks';

interface FeedSettings {
  /** How often TRAM is asked for the feed. */
  refreshMs: number;
  /** A feed not fetched for this long is served empty: better none than wrong. */
  staleAfterMs: number;
}

const FEEDS: Record<TramFeedKind, FeedSettings> = {
  'trip-updates': { refreshMs: 30_000, staleAfterMs: 2 * 60_000 },
  // Alerts change slowly, and an empty feed would clear them in OTP
  alerts: { refreshMs: 60_000, staleAfterMs: 10 * 60_000 },
};

interface StoredFeed {
  /** Exactly what TRAM sent, served to OTP as is. */
  bytes: Uint8Array;
  feed: transit_realtime.FeedMessage;
  fetchedAt: number;
  /** Order in which its request was started, to tell newer from older. */
  sequence: number;
}

/**
 * Relays TRAM's GTFS-RT feeds (trip updates and alerts of Trambaix and
 * Trambesòs) to OTP. TRAM's trip, stop and route ids are those of its static
 * GTFS, so the feeds need no matching: they are fetched with a fresh token
 * and kept in memory as they come.
 */
@Injectable()
export class TramRealtimeService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TramRealtimeService.name);
  private readonly feeds = new Map<string, StoredFeed>();
  private timers: NodeJS.Timeout[] = [];
  private requestSequence = 0;

  constructor(private readonly tramApi: TramApiService) {}

  onModuleInit(): void {
    if (!this.tramApi.isConfigured()) {
      this.logger.warn(
        'TRAM_CLIENT_ID / TRAM_CLIENT_SECRET are not set: the TRAM realtime feeds are off',
      );
      return;
    }
    for (const kind of Object.keys(FEEDS) as TramFeedKind[]) {
      // Not awaited, so the API starts without waiting for TRAM
      void this.refresh(kind);
      this.timers.push(
        setInterval(() => void this.refresh(kind), FEEDS[kind].refreshMs),
      );
    }
  }

  onModuleDestroy(): void {
    this.timers.forEach((timer) => clearInterval(timer));
  }

  /** The latest feed as protobuf; an empty feed if there is none or it is stale. */
  getFeedBytes(feedId: TramFeedId, kind: TramFeedKind): Uint8Array {
    return (
      this.getStored(feedId, kind)?.bytes ??
      transit_realtime.FeedMessage.encode(emptyFeed()).finish()
    );
  }

  /** The same feed, decoded. */
  getFeed(
    feedId: TramFeedId,
    kind: TramFeedKind,
  ): transit_realtime.FeedMessage {
    return this.getStored(feedId, kind)?.feed ?? emptyFeed();
  }

  /** Fetches one kind of feed of every network. On error the old one is kept. */
  async refresh(kind: TramFeedKind): Promise<void> {
    for (const network of TRAM_NETWORKS) {
      // Taken when the request starts: polls may overlap if TRAM is slow
      const sequence = ++this.requestSequence;
      try {
        const bytes = await this.tramApi.fetchFeed(kind, network.networkId);
        // Decoding checks that TRAM sent a feed and not, say, an error page
        const feed = transit_realtime.FeedMessage.decode(bytes);
        const feedKey = key(network.feedId, kind);
        // A slow response must not replace one asked for after it
        if ((this.feeds.get(feedKey)?.sequence ?? 0) > sequence) continue;
        this.feeds.set(feedKey, {
          bytes,
          feed,
          fetchedAt: Date.now(),
          sequence,
        });
      } catch (error) {
        this.logger.error(
          `Could not refresh the TRAM ${kind} of ${network.name}: ${String(error)}`,
        );
      }
    }
  }

  private getStored(
    feedId: TramFeedId,
    kind: TramFeedKind,
  ): StoredFeed | undefined {
    const stored = this.feeds.get(key(feedId, kind));
    if (!stored || Date.now() - stored.fetchedAt > FEEDS[kind].staleAfterMs) {
      return undefined;
    }
    return stored;
  }
}

function key(feedId: TramFeedId, kind: TramFeedKind): string {
  return `${feedId}|${kind}`;
}

function emptyFeed(): transit_realtime.FeedMessage {
  return transit_realtime.FeedMessage.create({
    header: {
      gtfsRealtimeVersion: '2.0',
      incrementality: transit_realtime.FeedHeader.Incrementality.FULL_DATASET,
      timestamp: Math.floor(Date.now() / 1000),
    },
    entity: [],
  });
}
