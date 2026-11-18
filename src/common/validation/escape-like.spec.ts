import { containsPattern, escapeLike, startsWithPattern } from './escape-like';

describe('escapeLike', () => {
  it('leaves plain text unchanged', () => {
    expect(escapeLike("Plaça d'Espanya")).toBe("Plaça d'Espanya");
  });

  it('escapes the LIKE wildcards', () => {
    expect(escapeLike('100%')).toBe('100\\%');
    expect(escapeLike('a_b')).toBe('a\\_b');
  });

  it('escapes the escape character first', () => {
    expect(escapeLike('a\\%')).toBe('a\\\\\\%');
  });

  it('turns a text made only of wildcards into a literal match', () => {
    expect(containsPattern('%')).toBe('%\\%%');
    expect(containsPattern('%%')).toBe('%\\%\\%%');
  });

  it('builds starts-with patterns', () => {
    expect(startsWithPattern('Sants_')).toBe('Sants\\_%');
  });
});
