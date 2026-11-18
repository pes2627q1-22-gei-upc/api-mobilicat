import { Authenticate, AuthenticationGuard } from '@nestjs/authentication';
import { applyDecorators, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiUnauthorizedResponse } from '@nestjs/swagger';

export interface AuthOptions {
  /**
   * Lets anonymous callers through, with `@AuthUser()` null. A token that is
   * sent is still verified: an invalid or expired one is a 401.
   */
  optional?: boolean;
}

/**
 * Requires a valid access token (`Authorization: Bearer <token>`) on a route,
 * or on every route of a controller: 401 otherwise. Routes without it stay
 * public. The user is then available with `@AuthUser()`.
 */
export function Auth(options: AuthOptions = {}) {
  return applyDecorators(
    Authenticate(options),
    UseGuards(AuthenticationGuard),
    ApiBearerAuth(),
    ApiUnauthorizedResponse({
      description: options.optional
        ? 'Invalid or expired access token'
        : 'Missing, invalid or expired access token',
    }),
  );
}
