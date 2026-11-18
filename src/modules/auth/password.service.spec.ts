import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const service = new PasswordService();

  it('hashes into a 16-byte seed and a 32-byte hash, salted per call', async () => {
    const first = await service.hash('correct horse battery');
    const second = await service.hash('correct horse battery');

    expect(first.passwordSeed).toHaveLength(16);
    expect(first.passwordHash).toHaveLength(32);
    expect(first.passwordSeed.equals(second.passwordSeed)).toBe(false);
    expect(first.passwordHash.equals(second.passwordHash)).toBe(false);
  });

  it('verifies the right password only', async () => {
    const digest = await service.hash('correct horse battery');

    await expect(service.verify('correct horse battery', digest)).resolves.toBe(
      true,
    );
    await expect(service.verify('correct horse batterY', digest)).resolves.toBe(
      false,
    );
  });

  it('verifies the same password written in another Unicode form', async () => {
    // é as one character (NFC), and as e plus a combining accent (NFD)
    const password = 'café au lait';
    const digest = await service.hash(password.normalize('NFC'));

    await expect(
      service.verify(password.normalize('NFD'), digest),
    ).resolves.toBe(true);
  });

  it('answers false for an unknown user', async () => {
    await expect(service.verify('correct horse battery', null)).resolves.toBe(
      false,
    );
  });

  it('answers false for an account without a password', async () => {
    await expect(
      service.verify('correct horse battery', {
        passwordSeed: null,
        passwordHash: null,
      }),
    ).resolves.toBe(false);
  });
});
