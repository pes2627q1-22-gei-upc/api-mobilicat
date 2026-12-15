import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../config/env.validation';
import type { TramFeedKind } from './tram-networks';

const TRAM_API_URL = 'https://opendata.tram.cat';
const TRAM_TIMEOUT_MS = 20_000;
/** A token this close to its expiry is renewed before it is used. */
const TOKEN_MARGIN_MS = 60_000;

const FEED_PATHS: Record<TramFeedKind, string> = {
  'trip-updates': '/api/v1/gtfsrealtime',
  alerts: '/api/v1/GtfsRealtimeAlerts',
};

interface TokenResponse {
  access_token: string;
  /** Seconds; TRAM gives 3600. */
  expires_in: number;
}

/**
 * Client of the TRAM Open Data API (opendata.tram.cat), which only serves
 * requests with an OAuth2 token (client credentials) that lasts an hour.
 * OTP cannot renew such a token, so the API asks for the feeds instead.
 */
@Injectable()
export class TramApiService {
  private readonly clientId: string;
  private readonly clientSecret: string;
  private token: { value: string; expiresAt: number } | null = null;
  /** The request for a token in flight, shared by concurrent callers. */
  private tokenRequest: Promise<string> | null = null;

  constructor(config: ConfigService<EnvironmentVariables, true>) {
    this.clientId = config.get('TRAM_CLIENT_ID', { infer: true });
    this.clientSecret = config.get('TRAM_CLIENT_SECRET', { infer: true });
  }

  /** Without credentials the TRAM realtime feeds stay off. */
  isConfigured(): boolean {
    return this.clientId !== '' && this.clientSecret !== '';
  }

  /** A GTFS-RT FeedMessage of one network, as the protobuf bytes TRAM sent. */
  async fetchFeed(kind: TramFeedKind, networkId: number): Promise<Uint8Array> {
    const path = `${FEED_PATHS[kind]}?networkId=${networkId}`;
    let response = await this.request(path, await this.getToken());
    if (response.status === 401) {
      // The token was revoked or expired early: try once with a new one
      this.token = null;
      response = await this.request(path, await this.getToken());
    }
    if (!response.ok) {
      throw new Error(`TRAM answered ${response.status} to ${path}`);
    }
    return new Uint8Array(await response.arrayBuffer());
  }

  private request(path: string, token: string): Promise<Response> {
    return fetch(`${TRAM_API_URL}${path}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        // The alerts are JSON unless protobuf is asked for
        Accept: 'application/x-protobuf',
      },
      signal: AbortSignal.timeout(TRAM_TIMEOUT_MS),
    });
  }

  private async getToken(): Promise<string> {
    if (this.token && Date.now() < this.token.expiresAt - TOKEN_MARGIN_MS) {
      return this.token.value;
    }
    this.tokenRequest ??= this.requestToken().finally(() => {
      this.tokenRequest = null;
    });
    return this.tokenRequest;
  }

  private async requestToken(): Promise<string> {
    const response = await fetch(`${TRAM_API_URL}/connect/token`, {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: this.clientId,
        client_secret: this.clientSecret,
      }),
      // A redirect would send the credentials to wherever it points
      redirect: 'error',
      signal: AbortSignal.timeout(TRAM_TIMEOUT_MS),
    });
    if (!response.ok) {
      // Never log the body sent: it carries the credentials
      throw new Error(`TRAM answered ${response.status} to /connect/token`);
    }
    const body = (await response.json()) as TokenResponse;
    this.token = {
      value: body.access_token,
      expiresAt: Date.now() + body.expires_in * 1000,
    };
    return body.access_token;
  }
}
