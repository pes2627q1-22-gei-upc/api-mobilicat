import type { DataSource } from 'typeorm';
import { TRole } from '../database/enums';
import { setUserRole } from './set-user-role';

describe('setUserRole', () => {
  const users = { findOneBy: jest.fn(), update: jest.fn() };
  const db = { getRepository: () => users } as unknown as DataSource;
  const marta = { userId: 'u1', nickname: 'marta', email: 'marta@example.com' };

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('finds the account by nickname', async () => {
    users.findOneBy.mockResolvedValue(marta);
    await expect(setUserRole(db, 'marta', TRole.ADMIN)).resolves.toBe(marta);
    expect(users.findOneBy).toHaveBeenCalledWith({ nickname: 'marta' });
    expect(users.update).toHaveBeenCalledWith(
      { userId: 'u1' },
      { role: TRole.ADMIN },
    );
  });

  it('finds the account by email, in lowercase', async () => {
    users.findOneBy.mockResolvedValue(marta);
    await setUserRole(db, 'Marta@Example.com', TRole.USER);
    expect(users.findOneBy).toHaveBeenCalledWith({
      email: 'marta@example.com',
    });
  });

  it('fails without changing anything if there is no such account', async () => {
    users.findOneBy.mockResolvedValue(null);
    await expect(setUserRole(db, 'nobody', TRole.ADMIN)).rejects.toThrow(
      'No account',
    );
    expect(users.update).not.toHaveBeenCalled();
  });
});
