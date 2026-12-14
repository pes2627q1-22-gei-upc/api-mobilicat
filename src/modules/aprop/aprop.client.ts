import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../config/env.validation';
import {
  cacheKeyOf,
  chunk,
  MAX_LOCATIONS_PER_REQUEST,
  parseEstimateResponse,
  roundTimeframe,
  toEstimateRequest,
} from './helpers/congestion.helper';
import type {
  CongestionEstimate,
  CongestionLocation,
  CongestionTimeframe,
} from './interfaces/congestion.interface';

export const APROP_ESTIMATE_PATH = '/api/v1/congestion/estimate';
/** Past this many entries, the expired ones are dropped. */
const CACHE_PRUNE_SIZE = 5000;

interface CacheEntry {
  estimate: CongestionEstimate;
  expiresAt: number;
}

/** A place still to ask about, and every caller id that wants its answer. */
interface PendingLocation {
  location: CongestionLocation;
  ids: string[];
}

/**
 * Client of the congestion API of AProp! (FiveGuys): how crowded some places
 * are expected to be during a timeframe, from the events nearby. We are the
 * consumer, AProp! the provider.
 *
 * It never throws: a timeout, an error answer or a broken body is logged and
 * the places affected come back without an estimate, so the caller works as
 * if AProp! did not exist. Off when APROP_API_KEY is empty.
 */
@Injectable()
export class ApropClient {
  private readonly logger = new Logger(ApropClient.name);
  private readonly url: string;
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private readonly cacheTtlMs: number;
  private readonly cache = new Map<string, CacheEntry>();

  constructor(config: ConfigService<EnvironmentVariables, true>) {
    this.url = new URL(
      APROP_ESTIMATE_PATH,
      config.get('APROP_BASE_URL', { infer: true }),
    ).toString();
    this.apiKey = config.get('APROP_API_KEY', { infer: true });
    this.timeoutMs = config.get('APROP_TIMEOUT_MS', { infer: true });
    this.cacheTtlMs = config.get('APROP_CACHE_TTL_S', { infer: true }) * 1000;
  }

  isConfigured(): boolean {
    return this.apiKey !== '';
  }

  /**
   * The estimate of every place, by the `id` of the place. Places at the
   * same spot (4 decimals) are asked once; answers are cached by place,
   * radius and timeframe, widened to 15 minute slots. Places without an
   * answer are missing from the map, which is empty when AProp! is off or
   * down.
   */
  async estimate(
    locations: readonly CongestionLocation[],
    timeframe: CongestionTimeframe,
  ): Promise<Map<string, CongestionEstimate>> {
    const estimates = new Map<string, CongestionEstimate>();
    if (!this.isConfigured() || locations.length === 0) return estimates;

    const slots = roundTimeframe(timeframe);
    const now = Date.now();
    const pending = new Map<string, PendingLocation>();
    for (const location of locations) {
      const key = cacheKeyOf(location, slots);
      const cached = this.cache.get(key);
      if (cached && cached.expiresAt > now) {
        estimates.set(location.id, cached.estimate);
        continue;
      }
      const same = pending.get(key);
      if (same) same.ids.push(location.id);
      else pending.set(key, { location, ids: [location.id] });
    }

    const batches = chunk([...pending], MAX_LOCATIONS_PER_REQUEST);
    await Promise.all(
      batches.map(async (batch) => {
        const answers = await this.request(
          batch.map(([, { location }]) => location),
          slots,
        );
        for (const [key, { location, ids }] of batch) {
          const estimate = answers.get(location.id);
          if (!estimate) continue;
          this.remember(key, estimate);
          for (const id of ids) estimates.set(id, estimate);
        }
      }),
    );
    return estimates;
  }

  /** One POST of at most 100 places; an empty map if it fails. */
  private async request(
    locations: CongestionLocation[],
    timeframe: CongestionTimeframe,
  ): Promise<Map<string, CongestionEstimate>> {
    try {
      const response = await fetch(this.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-API-Key': this.apiKey,
        },
        body: JSON.stringify(toEstimateRequest(locations, timeframe)),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (!response.ok) {
        throw new Error(
          `answered ${response.status}${await errorMessageOf(response)}`,
        );
      }
      return parseEstimateResponse(await response.json());
    } catch (error) {
      // Never log the request headers: they carry the key
      this.logger.warn(
        `No congestion data for ${locations.length} places: ${reasonOf(error)}`,
      );
      return new Map();
    }
  }

  private remember(key: string, estimate: CongestionEstimate): void {
    if (this.cacheTtlMs <= 0) return;
    const now = Date.now();
    if (this.cache.size >= CACHE_PRUNE_SIZE) {
      for (const [cachedKey, entry] of this.cache) {
        if (entry.expiresAt <= now) this.cache.delete(cachedKey);
      }
      // Still full of live entries: forget the oldest ones
      for (const cachedKey of this.cache.keys()) {
        if (this.cache.size < CACHE_PRUNE_SIZE) break;
        this.cache.delete(cachedKey);
      }
    }
    this.cache.set(key, { estimate, expiresAt: now + this.cacheTtlMs });
  }
}

/** The `error` of an error body, as `: <message>`, or nothing. */
async function errorMessageOf(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (
      typeof body === 'object' &&
      body !== null &&
      'error' in body &&
      typeof body.error === 'string'
    ) {
      return `: ${body.error}`;
    }
  } catch {
    // Not JSON: the status says enough
  }
  return '';
}

function reasonOf(error: unknown): string {
  if (error instanceof Error) {
    return error.name === 'TimeoutError' ? 'timed out' : error.message;
  }
  return String(error);
}
