import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;

/**
 * Encrypts the refresh tokens of Google for the database, as IV + tag +
 * ciphertext. Each one is tied to its user: a row copied to another user does
 * not decrypt.
 */
export class TokenCipher {
  private readonly key: Buffer;

  /** `key`: 32 bytes in hexadecimal. */
  constructor(key: string) {
    this.key = Buffer.from(key, 'hex');
  }

  encrypt(token: string, userId: string): Buffer {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.key, iv);
    cipher.setAAD(Buffer.from(userId));
    const encrypted = Buffer.concat([
      cipher.update(token, 'utf8'),
      cipher.final(),
    ]);
    return Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
  }

  /** Throws if the key or the user is another one, or the data is damaged. */
  decrypt(data: Buffer, userId: string): string {
    const textStart = IV_BYTES + TAG_BYTES;
    const decipher = createDecipheriv(
      ALGORITHM,
      this.key,
      data.subarray(0, IV_BYTES),
      { authTagLength: TAG_BYTES },
    );
    decipher.setAAD(Buffer.from(userId));
    decipher.setAuthTag(data.subarray(IV_BYTES, textStart));
    return Buffer.concat([
      decipher.update(data.subarray(textStart)),
      decipher.final(),
    ]).toString('utf8');
  }
}
