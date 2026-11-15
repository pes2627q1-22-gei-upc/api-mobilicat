import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { User } from '../../database/entities/user/user.entity';

// scrypt with OWASP's minimum cost (N=2^17, r=8, p=1, 128 MiB). users keeps
// only the seed (salt) and the hash, not these parameters: changing them
// makes every stored password fail to verify.
const SCRYPT_OPTIONS = { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 };
const SEED_BYTES = 16;
const HASH_BYTES = 32;

/** A password as users keeps it: the seed (salt) and the hash. */
export interface PasswordDigest {
  passwordSeed: Buffer;
  passwordHash: Buffer;
}

/** The digest of a user: both null for an account without a password. */
type StoredDigest = Pick<User, 'passwordSeed' | 'passwordHash'>;

function derive(password: string, seed: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    // NFKC, so the same password typed on different keyboards matches
    scrypt(
      password.normalize('NFKC'),
      seed,
      HASH_BYTES,
      SCRYPT_OPTIONS,
      (error, hash) => (error ? reject(error) : resolve(hash)),
    );
  });
}

/** Hashes and checks passwords in the format of users.password_seed/hash. */
@Injectable()
export class PasswordService {
  // Checked when the user does not exist, so that the answer takes as long as
  // for a wrong password and does not reveal which accounts exist.
  private readonly dummySeed = randomBytes(SEED_BYTES);

  async hash(password: string): Promise<PasswordDigest> {
    const passwordSeed = randomBytes(SEED_BYTES);
    return { passwordSeed, passwordHash: await derive(password, passwordSeed) };
  }

  /**
   * Constant-time check. Pass `null` for an unknown user: always `false`, as
   * for an account without a password.
   */
  async verify(
    password: string,
    digest: StoredDigest | null,
  ): Promise<boolean> {
    const hash = await derive(password, digest?.passwordSeed ?? this.dummySeed);
    const expected = digest?.passwordHash;
    return (
      expected != null &&
      hash.length === expected.length &&
      timingSafeEqual(hash, expected)
    );
  }
}
