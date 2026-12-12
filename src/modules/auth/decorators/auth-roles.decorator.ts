import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { ApiForbiddenResponse } from '@nestjs/swagger';
import type { TRole } from '../../../database/enums';
import { ROLES_KEY, RolesGuard } from '../guards/roles.guard';
import { Auth } from './auth.decorator';

/**
 * Like `@Auth()`, but only for users with one of these roles: 401 without a
 * valid token, 403 with the token of another role. It goes on a route or on
 * a whole controller, instead of `@Auth()`.
 */
export function AuthRoles(...roles: [TRole, ...TRole[]]) {
  return applyDecorators(
    // Its guard goes first: RolesGuard needs the user
    Auth(),
    SetMetadata(ROLES_KEY, roles),
    UseGuards(RolesGuard),
    ApiForbiddenResponse({ description: `Only for: ${roles.join(', ')}` }),
  );
}
