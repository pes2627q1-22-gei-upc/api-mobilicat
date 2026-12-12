import {
  AVATAR_CONTENT_TYPES,
  type AvatarContentType,
} from '../users.constants';

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

/**
 * The type of an image, read from its first bytes, or null if it is not a
 * JPEG, PNG or WebP. The Content-Type header alone says what the client
 * claims, not what it sent.
 */
export function imageTypeOf(data: Buffer): AvatarContentType | null {
  if (
    data.length >= 3 &&
    data[0] === 0xff &&
    data[1] === 0xd8 &&
    data[2] === 0xff
  ) {
    return 'image/jpeg';
  }
  if (data.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    return 'image/png';
  }
  // RIFF, the size of the file (4 bytes), then WEBP
  if (
    data.length >= 12 &&
    data.toString('latin1', 0, 4) === 'RIFF' &&
    data.toString('latin1', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

/**
 * The media type of a Content-Type header, without its parameters and in
 * lowercase, if it is one a profile picture can have; else null.
 */
export function avatarContentTypeOf(
  header: string | undefined,
): AvatarContentType | null {
  const type = header?.split(';')[0].trim().toLowerCase();
  return AVATAR_CONTENT_TYPES.find((allowed) => allowed === type) ?? null;
}
