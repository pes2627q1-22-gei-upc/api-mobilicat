import { JwtError, JwtVerifier, type JwtClaims } from '@nestjs/authentication';
import {
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../config/env.validation';

// Google's issuer, as in its OpenID Connect discovery document, and its keys
export const GOOGLE_ISSUER = 'https://accounts.google.com';
export const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';

// Longest users.preferred_name, as RegisterDto accepts it
const NAME_MAX_LENGTH = 50;

/** The Google account of a valid ID token. */
export interface GoogleAccount {
  /** Google's stable id of the account. */
  sub: string;
  /** Verified by Google. In lowercase, as users.email. */
  email: string;
  /** First name, else full name, when the token has one. */
  name?: string;
}

/** The first non-blank string, trimmed to fit users.preferred_name. */
function displayName(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === 'string' && value.trim() !== '') {
      return value.trim().slice(0, NAME_MAX_LENGTH);
    }
  }
  return undefined;
}

/**
 * Checks the ID tokens that the app gets from Google Sign-In: signed with
 * Google's keys (fetched and cached), issued by Google, for one of our client
 * IDs (`GOOGLE_CLIENT_IDS`) and not expired.
 */
@Injectable()
export class GoogleIdTokenService {
  // Null without client IDs: Google sign-in is off
  private readonly verifier: JwtVerifier | null;

  constructor(config: ConfigService<EnvironmentVariables, true>) {
    const clientIds = config.get('GOOGLE_CLIENT_IDS', { infer: true });
    // Google signs the tokens of every app with the same keys, so only the
    // audience tells ours apart: never a verifier without it.
    this.verifier =
      clientIds.length > 0
        ? new JwtVerifier({
            jwks: GOOGLE_JWKS_URL,
            issuer: GOOGLE_ISSUER,
            audience: clientIds,
            // Google's clock may be a few seconds off ours
            clockTolerance: '30s',
          })
        : null;
  }

  /**
   * The account of a valid ID token: 401 if invalid, 403 if Google has not
   * verified its email, 503 if Google sign-in is off.
   */
  async verify(idToken: string): Promise<GoogleAccount> {
    if (!this.verifier) {
      throw new ServiceUnavailableException('Google sign-in is not configured');
    }
    let claims: JwtClaims;
    try {
      claims = await this.verifier.verify(idToken);
    } catch (error) {
      // Anything else (Google's keys unreachable) is an outage, not a 401
      if (error instanceof JwtError) {
        throw new UnauthorizedException('Invalid Google token');
      }
      throw error;
    }
    const { sub, email } = claims;
    if (typeof sub !== 'string' || typeof email !== 'string') {
      throw new UnauthorizedException('Invalid Google token');
    }
    if (claims.email_verified !== true) {
      throw new ForbiddenException('Google has not verified this email');
    }
    return {
      sub,
      email: email.toLowerCase(),
      name: displayName(claims.given_name, claims.name),
    };
  }
}
