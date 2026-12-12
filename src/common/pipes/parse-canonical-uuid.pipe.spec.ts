import { BadRequestException } from '@nestjs/common';
import { ParseCanonicalUuidPipe } from './parse-canonical-uuid.pipe';

const UUID = 'b00a83a4-8300-472e-b111-7e366c6f30a1';
const metadata = { type: 'param', data: 'id' } as const;

describe('ParseCanonicalUuidPipe', () => {
  const pipe = new ParseCanonicalUuidPipe();

  it('keeps a lowercase UUID', async () => {
    await expect(pipe.transform(UUID, metadata)).resolves.toBe(UUID);
  });

  it('lowercases an uppercase UUID', async () => {
    await expect(pipe.transform(UUID.toUpperCase(), metadata)).resolves.toBe(
      UUID,
    );
  });

  it('answers 400 to something that is not a UUID', async () => {
    await expect(pipe.transform('42', metadata)).rejects.toThrow(
      BadRequestException,
    );
  });
});
