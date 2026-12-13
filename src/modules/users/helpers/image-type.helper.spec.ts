import { avatarContentTypeOf, imageTypeOf } from './image-type.helper';
import { JPEG, PNG, WEBP } from './image.fixture';

describe('imageTypeOf', () => {
  it.each([
    ['a JPEG', JPEG, 'image/jpeg'],
    ['a PNG', PNG, 'image/png'],
    ['a WebP', WEBP, 'image/webp'],
  ])('recognises %s', (_, data, type) => {
    expect(imageTypeOf(data)).toBe(type);
  });

  it.each([
    ['an empty buffer', Buffer.alloc(0)],
    ['text', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')],
    ['a GIF', Buffer.from('GIF89a', 'latin1')],
    ['half a JPEG signature', Buffer.from([0xff, 0xd8])],
    ['a RIFF that is not WebP', Buffer.from('RIFF\0\0\0\0WAVE', 'latin1')],
  ])('gives null for %s', (_, data) => {
    expect(imageTypeOf(data)).toBeNull();
  });
});

describe('avatarContentTypeOf', () => {
  it.each([
    ['image/jpeg', 'image/jpeg'],
    ['IMAGE/PNG', 'image/png'],
    ['image/webp; charset=binary', 'image/webp'],
  ])('reads %j', (header, type) => {
    expect(avatarContentTypeOf(header)).toBe(type);
  });

  it.each([undefined, '', 'image/gif', 'image/svg+xml', 'application/json'])(
    'gives null for %j',
    (header) => {
      expect(avatarContentTypeOf(header)).toBeNull();
    },
  );
});
