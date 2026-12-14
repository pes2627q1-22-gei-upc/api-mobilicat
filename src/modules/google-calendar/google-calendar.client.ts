import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../config/env.validation';
import { TPlatform } from '../../database/enums';
import type { GoogleEvent } from './helpers/trip-event.helper';

export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const GOOGLE_REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
export const GOOGLE_EVENTS_URL =
  'https://www.googleapis.com/calendar/v3/calendars/primary/events';
export const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';

const TIMEOUT_MS = 5000;

/** An error answer of Google. `status` is 0 if it did not answer. */
export class GoogleApiError extends Error {
  constructor(
    readonly status: number,
    /** OAuth error code, such as `invalid_grant`. */
    readonly code?: string,
  ) {
    super(`Google answered ${status}${code ? ` (${code})` : ''}`);
  }
}

/** What Google gives for an authorization code. */
export interface GoogleGrant {
  accessToken: string;
  /** Missing if Google had already given one and did not ask again. */
  refreshToken?: string;
  scopes: string[];
  /** Email of the account. */
  account: string | null;
}

type JsonObject = Record<string, unknown>;

/**
 * HTTP client of Google: OAuth tokens and events of the main calendar of the
 * user. Its errors are always a GoogleApiError, which never carries a token.
 */
@Injectable()
export class GoogleCalendarClient {
  private readonly clientId: string | undefined;
  private readonly clientSecret: string;

  constructor(config: ConfigService<EnvironmentVariables, true>) {
    this.clientId = config.get('GOOGLE_CLIENT_IDS', { infer: true })[0];
    this.clientSecret = config.get('GOOGLE_CLIENT_SECRET', { infer: true });
  }

  isConfigured(): boolean {
    return Boolean(this.clientId && this.clientSecret);
  }

  async exchangeCode(code: string, platform: TPlatform): Promise<GoogleGrant> {
    const body = await this.postToken({
      grant_type: 'authorization_code',
      code,
      // Fixed by Google: the code came from a popup on the web, and from the
      // Google Sign-In SDK on a phone
      redirect_uri: platform === TPlatform.WEB ? 'postmessage' : '',
    });
    return {
      accessToken: body.access_token,
      refreshToken:
        typeof body.refresh_token === 'string' ? body.refresh_token : undefined,
      scopes: typeof body.scope === 'string' ? body.scope.split(' ') : [],
      account: emailOf(body.id_token),
    };
  }

  /** A new access token. `invalid_grant` if the user took the access away. */
  async refresh(refreshToken: string): Promise<string> {
    const body = await this.postToken({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    });
    return body.access_token;
  }

  /** Gives the access back to Google. */
  async revoke(refreshToken: string): Promise<void> {
    await request(GOOGLE_REVOKE_URL, {
      method: 'POST',
      body: new URLSearchParams({ token: refreshToken }),
    });
  }

  /** Writes the event, whether it exists or not. */
  async saveEvent(
    accessToken: string,
    eventId: string,
    event: GoogleEvent,
  ): Promise<void> {
    try {
      await sendEvent('PUT', `/${eventId}`, accessToken, event);
    } catch (error) {
      if (!isMissing(error)) throw error;
      await sendEvent('POST', '', accessToken, { id: eventId, ...event });
    }
  }

  /** Deletes the event. Fine if the user had already done it. */
  async deleteEvent(accessToken: string, eventId: string): Promise<void> {
    try {
      await sendEvent('DELETE', `/${eventId}`, accessToken);
    } catch (error) {
      if (!isMissing(error)) throw error;
    }
  }

  private async postToken(
    fields: Record<string, string>,
  ): Promise<JsonObject & { access_token: string }> {
    const response = await request(GOOGLE_TOKEN_URL, {
      method: 'POST',
      body: new URLSearchParams({
        ...fields,
        client_id: this.clientId ?? '',
        client_secret: this.clientSecret,
      }),
    });
    const body = await jsonOf(response);
    if (typeof body.access_token !== 'string') throw new GoogleApiError(502);
    return { ...body, access_token: body.access_token };
  }
}

function sendEvent(
  method: 'PUT' | 'POST' | 'DELETE',
  path: string,
  accessToken: string,
  event?: object,
): Promise<Response> {
  return request(`${GOOGLE_EVENTS_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: event && JSON.stringify(event),
  });
}

async function request(url: string, init: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new GoogleApiError(0);
  }
  if (response.ok) return response;
  // OAuth errors are a string; those of the Calendar API, an object
  const { error } = await jsonOf(response);
  throw new GoogleApiError(
    response.status,
    typeof error === 'string' ? error : undefined,
  );
}

/** The body, or an empty object if it is not a JSON one. */
async function jsonOf(response: Response): Promise<JsonObject> {
  try {
    return ((await response.json()) as JsonObject | null) ?? {};
  } catch {
    return {};
  }
}

function isMissing(error: unknown): boolean {
  return (
    error instanceof GoogleApiError &&
    (error.status === 404 || error.status === 410)
  );
}

/**
 * Email in an ID token. Its signature is not checked: it comes straight from
 * Google and is only shown to the user.
 */
function emailOf(idToken: unknown): string | null {
  if (typeof idToken !== 'string') return null;
  try {
    const { email } = JSON.parse(
      Buffer.from(idToken.split('.')[1], 'base64url').toString('utf8'),
    ) as JsonObject;
    return typeof email === 'string' ? email : null;
  } catch {
    return null;
  }
}
