import { sanitizeText } from './sanitize-text';

describe('sanitizeText', () => {
  it('trims and collapses spaces', () => {
    expect(sanitizeText('   Sagrada   Família  ')).toBe('Sagrada Família');
  });

  it('turns control characters into spaces', () => {
    expect(sanitizeText('Sants\tEstació\n')).toBe('Sants Estació');
    expect(sanitizeText('a\u0000\u0007b')).toBe('a b');
    expect(sanitizeText('\u001b[31mred')).toBe('[31mred');
  });

  it('keeps accents and quotes', () => {
    expect(sanitizeText("L'Hospitalet · Àngel")).toBe("L'Hospitalet · Àngel");
  });

  it('returns non-strings as they are', () => {
    expect(sanitizeText(undefined)).toBeUndefined();
    expect(sanitizeText(['a'])).toEqual(['a']);
  });
});
