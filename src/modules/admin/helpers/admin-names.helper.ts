import type { Route } from '../../../database/entities/gtfs/route.entity';
import type { User } from '../../../database/entities/user/user.entity';
import type { AdminUserRefDto } from '../dto/admin-responses.dto';

/** The name of a line for the panel: "V15", or its long name. */
export function lineName(route: Route | null | undefined): string | null {
  return route ? (route.routeShortName ?? route.routeLongName) : null;
}

/** A user named in another row. Null without one, or if it was deleted. */
export function toUserRef(
  user: User | null | undefined,
  blocked: ReadonlySet<string>,
): AdminUserRefDto | null {
  return user
    ? {
        userId: user.userId,
        nickname: user.nickname,
        preferredName: user.preferredName,
        role: user.role,
        blocked: blocked.has(user.userId),
      }
    : null;
}
