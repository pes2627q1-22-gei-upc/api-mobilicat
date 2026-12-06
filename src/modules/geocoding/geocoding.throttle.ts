import type { ThrottlerModuleOptions } from '@nestjs/throttler';

/**
 * Requests per user to /geocoding. With no cache every request reaches the
 * provider, so this is what keeps a client (or a bug in one) from flooding
 * it. Autocomplete, debounced, is a few requests a second at most. The
 * limits are shared by the three endpoints.
 */
export const GEOCODING_THROTTLE: ThrottlerModuleOptions = {
  throttlers: [
    { name: 'second', ttl: 1000, limit: 10 },
    { name: 'minute', ttl: 60_000, limit: 300 },
  ],
  // The guard runs after the one of @Auth(), so the user is known; the IP is
  // only a fallback
  getTracker: (req: { user?: { userId?: string } | null; ip?: string }) =>
    req.user?.userId ?? req.ip ?? 'unknown',
  // One budget per user for all of /geocoding. The default key includes the
  // route handler, which would give each endpoint its own limit (3x the
  // traffic to the provider)
  generateKey: (_context, tracker, throttlerName) =>
    `geocoding:${throttlerName}:${tracker}`,
};
