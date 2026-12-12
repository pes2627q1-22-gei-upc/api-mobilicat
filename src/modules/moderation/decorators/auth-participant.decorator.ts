import { applyDecorators, UseGuards } from '@nestjs/common';
import { ApiForbiddenResponse } from '@nestjs/swagger';
import { Auth } from '../../auth/decorators/auth.decorator';
import { NotBlockedGuard } from '../guards/not-blocked.guard';
import { ACCOUNT_BLOCKED } from '../moderation.constants';

/**
 * Like `@Auth()`, for the routes that publish something other users see: an
 * account blocked by an administrator gets a 403 `account_blocked`. Blocked
 * accounts can still read, and delete what they wrote.
 */
export function AuthParticipant() {
  return applyDecorators(
    // Its guard goes first: NotBlockedGuard needs the user
    Auth(),
    UseGuards(NotBlockedGuard),
    ApiForbiddenResponse({
      description: `Blocked account (errorCode: ${ACCOUNT_BLOCKED}) or not allowed`,
    }),
  );
}
