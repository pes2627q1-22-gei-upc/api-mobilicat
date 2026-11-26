import { canonicalUuid } from './canonical-uuid';

const UUID = 'b00a83a4-8300-472e-b111-7e366c6f30a1';

describe('canonicalUuid', () => {
  it('lowercases a string', () => {
    expect(canonicalUuid(UUID.toUpperCase())).toBe(UUID);
    expect(canonicalUuid(UUID)).toBe(UUID);
  });

  it.each([[undefined], [null], [42]])('leaves %p alone', (value) => {
    expect(canonicalUuid(value)).toBe(value);
  });
});
