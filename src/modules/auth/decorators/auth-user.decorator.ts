import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { User } from '../../../database/entities/user/user.entity';

const authUser = createParamDecorator(
  (keys: (keyof User)[], context: ExecutionContext) => {
    // Set by the guard of @Auth(): null when an optional route is anonymous
    const { user } = context
      .switchToHttp()
      .getRequest<{ user?: User | null }>();
    if (user === undefined) {
      throw new Error(
        '@AuthUser() needs @Auth() on the route or on its controller',
      );
    }
    if (user === null || keys.length === 0) {
      return user;
    }
    if (keys.length === 1) {
      return user[keys[0]];
    }
    return Object.fromEntries(keys.map((key) => [key, user[key]]));
  },
);

/**
 * The user who makes the request, on a route protected with `@Auth()`:
 *
 * - `@AuthUser() user: User`: the whole user.
 * - `@AuthUser('userId') userId: string`: one attribute.
 * - `@AuthUser('nickname', 'email') user: Pick<User, 'nickname' | 'email'>`:
 *   only those attributes.
 *
 * `null` when an `@Auth({ optional: true })` route is called anonymously.
 * The user is loaded without relations, and without passwordSeed and
 * passwordHash.
 */
export function AuthUser(...keys: (keyof User)[]): ParameterDecorator {
  return authUser(keys);
}
