import type { DataSource } from 'typeorm';
import { User } from '../database/entities/user/user.entity';
import type { TRole } from '../database/enums';

/**
 * Gives the role to the active account with this nickname, or email if it has
 * an @ (as in the login). Throws if there is none.
 */
export async function setUserRole(
  db: DataSource,
  identifier: string,
  role: TRole,
): Promise<User> {
  const users = db.getRepository(User);
  const user = await users.findOneBy(
    identifier.includes('@')
      ? { email: identifier.toLowerCase() }
      : { nickname: identifier },
  );
  if (!user) {
    throw new Error(`No account with the nickname or email ${identifier}`);
  }
  await users.update({ userId: user.userId }, { role });
  return user;
}
