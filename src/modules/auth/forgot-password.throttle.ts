import type { ThrottlerModuleOptions } from '@nestjs/throttler';

/**
 * Requests to POST /auth/password/forgot per email address, whether it has an
 * account or not: nobody can fill someone else's inbox, nor spend our Resend
 * quota on it. Not per IP: behind the Cloudflare tunnel, every request comes
 * from the same one.
 */
export const FORGOT_PASSWORD_THROTTLE: ThrottlerModuleOptions = {
  throttlers: [
    { name: 'minute', ttl: 60_000, limit: 1 },
    { name: 'hour', ttl: 3_600_000, limit: 5 },
  ],
  // Guards run before the body is validated
  getTracker: (req: { body?: { email?: unknown }; ip?: string }) => {
    const email = req.body?.email;
    return typeof email === 'string'
      ? email.trim().toLowerCase()
      : (req.ip ?? 'unknown');
  },
  generateKey: (_context, tracker, throttlerName) =>
    `forgot-password:${throttlerName}:${tracker}`,
};
