import type { Duration } from '@nestjs/authentication';
import Joi from 'joi';
import { parseServiceAccount } from './firebase-service-account';

// The string form of Duration, the only one an environment variable has
type DurationString = Exclude<Duration, number>;

export interface EnvironmentVariables {
  NODE_ENV: 'development' | 'production' | 'test';
  PORT: number;
  DATABASE_HOST: string;
  DATABASE_PORT: number;
  DATABASE_USER: string;
  DATABASE_PASSWORD: string;
  DATABASE_NAME: string;
  DATABASE_RUN_MIGRATIONS: boolean;
  CORS_ORIGINS: string[];
  SWAGGER_ENABLED: boolean;
  OTP_URL: string;
  OTP_TIMEOUT_MS: number;
  OTP_SYNC_ENABLED: boolean;
  /** Saves the real delays of the departures every 2 minutes. */
  DELAY_HISTORY_ENABLED: boolean;
  /**
   * Arrival reports a call needs before it goes into the community GTFS-RT
   * feed. 1 trusts every report; raise it as the user base grows.
   */
  ARRIVAL_REPORTS_MIN_REPORTS: number;
  /** Geocoder behind /geocoding; only `icgc` for now. */
  GEOCODING_PROVIDER: GeocodingProviderName;
  GEOCODING_URL: string;
  GEOCODING_TIMEOUT_MS: number;
  /** TMB API credentials; without them the TMB realtime feed stays off. */
  TMB_APP_ID: string;
  TMB_APP_KEY: string;
  /** TRAM Open Data credentials; without them the TRAM realtime feeds stay off. */
  TRAM_CLIENT_ID: string;
  TRAM_CLIENT_SECRET: string;
  /** HMAC key (HS256) that signs the access tokens. */
  JWT_ACCESS_SECRET: string;
  JWT_ACCESS_EXPIRES_IN: DurationString;
  /** Lifetime of each refresh token; every refresh issues a new one. */
  JWT_REFRESH_EXPIRES_IN: DurationString;
  /**
   * OAuth client IDs whose Google ID tokens are accepted (their `aud`).
   * Without them, Google sign-in stays off.
   */
  GOOGLE_CLIENT_IDS: string[];
  /** Secret of the first client ID (the Web one). Only for Google Calendar. */
  GOOGLE_CLIENT_SECRET: string;
  /**
   * Encrypts the Google permissions in the database: 32 bytes in hexadecimal.
   * Without it or the secret, Google Calendar stays off.
   */
  GOOGLE_TOKENS_KEY: string;
  /**
   * Key file of the Firebase service account, in base64. Without it, push
   * notifications stay off.
   */
  FIREBASE_SERVICE_ACCOUNT_BASE64: string;
  /** Resend API key; without it, no email is sent (password recovery off). */
  RESEND_API_KEY: string;
  /** Sender of the emails, of a domain verified in Resend. */
  EMAIL_FROM: string;
  /** Origin of the web app: the links in the emails point to it. */
  APP_URL: string;
  /** AProp! congestion API. Without APROP_API_KEY the integration is off. */
  APROP_BASE_URL: string;
  APROP_API_KEY: string;
  APROP_TIMEOUT_MS: number;
  /** Seconds an AProp! answer is reused; 0 turns the cache off. */
  APROP_CACHE_TTL_S: number;
  /** Minutes added, only to sort the routes, at a fully crowded stop. */
  CONGESTION_PENALTY_TRANSFER_MIN: number;
  CONGESTION_PENALTY_BOARD_MIN: number;
  CONGESTION_PENALTY_ALIGHT_MIN: number;
  /** Most minutes a route can be penalized in total. */
  CONGESTION_PENALTY_MAX_MIN: number;
}

export const GEOCODING_PROVIDERS = ['icgc'] as const;
export type GeocodingProviderName = (typeof GEOCODING_PROVIDERS)[number];

// Accepts a comma-separated string wherever an array is expected.
const JoiWithCsv: Joi.Root = Joi.extend({
  type: 'array',
  base: Joi.array(),
  coerce: {
    from: 'string',
    method: (value: string) => ({
      value: value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    }),
  },
});

// An origin is scheme://host[:port], with no path or trailing slash.
const origin = Joi.string()
  .custom((value: string, helpers) =>
    URL.canParse(value) && new URL(value).origin === value
      ? value
      : helpers.error('origin.invalid'),
  )
  .messages({
    'origin.invalid':
      '{{#label}} must be an origin like http://localhost:5173 (got "{{#value}}")',
  });

// A duration as @nestjs/authentication reads it: 30s, 15m, 6h, 30d, 1w...
const duration = Joi.string()
  .pattern(/^\d+(ms|s|m|h|d|w)$/)
  .messages({
    'string.pattern.base':
      '{{#label}} must be a duration like 15m, 6h or 30d (got "{{#value}}")',
  });

const serviceAccount = Joi.string()
  .custom((value: string, helpers) => {
    try {
      parseServiceAccount(value);
      return value;
    } catch {
      return helpers.error('serviceAccount.invalid');
    }
  })
  // Without the value: it is a secret
  .messages({
    'serviceAccount.invalid':
      '{{#label}} must be the key file of a Firebase service account, in base64',
  });

const tokensKey = Joi.string()
  .pattern(/^[\da-f]{64}$/i)
  // Without the value: it is a secret
  .messages({
    'string.pattern.base':
      '{{#label}} must be 32 bytes in hexadecimal (64 characters)',
  });

export const envValidationSchema = Joi.object<EnvironmentVariables, true>({
  NODE_ENV: Joi.string().valid('development', 'production', 'test').required(),
  PORT: Joi.number().port().default(3000),
  DATABASE_HOST: Joi.string().hostname().required(),
  DATABASE_PORT: Joi.number().port().required(),
  DATABASE_USER: Joi.string().required(),
  DATABASE_PASSWORD: Joi.string().required(),
  DATABASE_NAME: Joi.string().required(),
  DATABASE_RUN_MIGRATIONS: Joi.boolean().default(true),
  CORS_ORIGINS: JoiWithCsv.array().items(origin).min(1).required(),
  SWAGGER_ENABLED: Joi.boolean().default(false),
  OTP_URL: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .default('http://localhost:8080')
    .required(),
  OTP_TIMEOUT_MS: Joi.number().integer().min(1).default(10000),
  OTP_SYNC_ENABLED: Joi.boolean().default(true),
  DELAY_HISTORY_ENABLED: Joi.boolean().default(true),
  ARRIVAL_REPORTS_MIN_REPORTS: Joi.number().integer().min(1).default(1),
  GEOCODING_PROVIDER: Joi.string()
    .valid(...GEOCODING_PROVIDERS)
    .default('icgc'),
  GEOCODING_URL: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .default('https://eines.icgc.cat/geocodificador'),
  GEOCODING_TIMEOUT_MS: Joi.number().integer().min(1).default(3000),
  TMB_APP_ID: Joi.string().allow('').default(''),
  TMB_APP_KEY: Joi.string().allow('').default(''),
  TRAM_CLIENT_ID: Joi.string().allow('').default(''),
  TRAM_CLIENT_SECRET: Joi.string().allow('').default(''),
  // HS256 needs a key of at least 32 bytes
  JWT_ACCESS_SECRET: Joi.string().min(32).required(),
  JWT_ACCESS_EXPIRES_IN: duration.default('15m'),
  JWT_REFRESH_EXPIRES_IN: duration.default('30d'),
  GOOGLE_CLIENT_IDS: JoiWithCsv.array().items(Joi.string()).default([]),
  GOOGLE_CLIENT_SECRET: Joi.string().allow('').default(''),
  GOOGLE_TOKENS_KEY: tokensKey.allow('').default(''),
  FIREBASE_SERVICE_ACCOUNT_BASE64: serviceAccount.allow('').default(''),
  RESEND_API_KEY: Joi.string().allow('').default(''),
  EMAIL_FROM: Joi.string().default('MobiliCat <no-reply@mobili.cat>'),
  APP_URL: origin.default('https://mobili.cat'),
  APROP_BASE_URL: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .default('https://api-aprop-prod.onrender.com'),
  APROP_API_KEY: Joi.string().allow('').default(''),
  APROP_TIMEOUT_MS: Joi.number().integer().min(1).default(2000),
  APROP_CACHE_TTL_S: Joi.number().integer().min(0).default(600),
  CONGESTION_PENALTY_TRANSFER_MIN: Joi.number().min(0).default(6),
  CONGESTION_PENALTY_BOARD_MIN: Joi.number().min(0).default(4),
  CONGESTION_PENALTY_ALIGHT_MIN: Joi.number().min(0).default(2),
  CONGESTION_PENALTY_MAX_MIN: Joi.number().min(0).default(10),
});

/**
 * Validates and converts the raw environment (strings) into typed values.
 * Throws with every problem listed at once so the app refuses to boot.
 */
export function validateEnv(
  config: Record<string, unknown>,
): EnvironmentVariables {
  const { error, value } = envValidationSchema.validate(config, {
    abortEarly: false,
    allowUnknown: true,
    stripUnknown: true,
  });

  if (error) {
    const problems = error.details
      .map((detail) => `  - ${detail.message}`)
      .join('\n');
    throw new Error(
      `Invalid environment configuration:\n${problems}\n` +
        'Check your .env file (see .env.example).',
    );
  }

  return value;
}
