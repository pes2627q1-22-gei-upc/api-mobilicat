import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { User } from '../../../database/entities/user/user.entity';
import type { TRole } from '../../../database/enums';

/** Roles that can use a route. Set by @AuthRoles(). */
export const ROLES_KEY = 'auth:roles';

/**
 * Lets through only the users with one of the roles of @AuthRoles(): 403
 * otherwise. It runs after the guard of @Auth(), which loads the user from
 * the database on every request: a role that is taken away stops working at
 * once, without waiting for the access token to expire.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<TRole[] | undefined>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    const { user } = context
      .switchToHttp()
      .getRequest<{ user?: User | null }>();
    // Without roles or without a user nobody gets in
    if (!user || !roles?.includes(user.role)) {
      throw new ForbiddenException('Your account cannot use this route');
    }
    return true;
  }
}
