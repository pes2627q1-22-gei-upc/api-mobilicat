import { TokenCipher } from './token-cipher.helper';

const MARTA = '6f1c2e3d-0000-4000-8000-000000000001';
const PAU = '6f1c2e3d-0000-4000-8000-000000000002';

describe('TokenCipher', () => {
  const cipher = new TokenCipher('ab'.repeat(32));

  it('decrypts what it encrypted', () => {
    const data = cipher.encrypt('1//refresh', MARTA);

    expect(data.includes('refresh')).toBe(false);
    expect(cipher.decrypt(data, MARTA)).toBe('1//refresh');
  });

  it('never gives the same result twice', () => {
    const [a, b] = [1, 2].map(() => cipher.encrypt('1//refresh', MARTA));

    expect(a.equals(b)).toBe(false);
  });

  it('rejects another user, another key and changed data', () => {
    const data = cipher.encrypt('1//refresh', MARTA);
    const changed = Buffer.from(data);
    changed[changed.length - 1] ^= 1;

    expect(() => cipher.decrypt(data, PAU)).toThrow();
    expect(() =>
      new TokenCipher('cd'.repeat(32)).decrypt(data, MARTA),
    ).toThrow();
    expect(() => cipher.decrypt(changed, MARTA)).toThrow();
  });
});
