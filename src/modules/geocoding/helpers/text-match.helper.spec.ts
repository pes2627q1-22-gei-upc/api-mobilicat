import { rankByTextMatch, textMatchScore, toWords } from './text-match.helper';

describe('toWords', () => {
  it('lowercases, drops accents and splits on punctuation', () => {
    expect(toWords('Plaça de Catalunya, BARCELONA')).toEqual([
      'placa',
      'de',
      'catalunya',
      'barcelona',
    ]);
    expect(toWords('C-25 143.0')).toEqual(['c', '25', '143', '0']);
    expect(toWords('  ·  ')).toEqual([]);
  });
});

describe('textMatchScore', () => {
  it('is 1 when every word of the query starts a word of the text', () => {
    expect(textMatchScore('pl catalunya', 'Estació Plaça de Catalunya')).toBe(
      1,
    );
    expect(textMatchScore('c-25 143', 'C-25 143.0')).toBe(1);
  });

  it('counts the share of words that match', () => {
    expect(textMatchScore('pl catalunya', 'Metro Catalunya')).toBe(0.5);
    expect(textMatchScore('sants', 'Carrer de Santa Anna')).toBe(0);
  });

  it('leaves stop words out of the query', () => {
    expect(textMatchScore('estacio de sants', 'Estació Sants, Barcelona')).toBe(
      1,
    );
    expect(
      textMatchScore('estacio de sants', "Barri de l'Estació, Ripoll"),
    ).toBe(0.5);
  });

  it('uses the stop words when the query has nothing else', () => {
    expect(textMatchScore('la', 'la Sagrada Família')).toBe(1);
  });

  it('is 0 for a query without words', () => {
    expect(textMatchScore('--', 'Sants')).toBe(0);
  });
});

describe('rankByTextMatch', () => {
  it('puts the best matches first and keeps the order of ties', () => {
    const labels = [
      'Carrer de Santa Anna, Barcelona',
      'Sants, Barcelona',
      'Carrer de Santa Llúcia, Barcelona',
      'Estació de Sants, Barcelona',
    ];

    expect(rankByTextMatch(labels, 'sants', (label) => label)).toEqual([
      'Sants, Barcelona',
      'Estació de Sants, Barcelona',
      'Carrer de Santa Anna, Barcelona',
      'Carrer de Santa Llúcia, Barcelona',
    ]);
  });

  it('orders ties with the tie break, and only ties', () => {
    const places = [
      { label: 'Escola Industrial i Plaça de Catalunya, Terrassa', km: 23 },
      { label: 'Metro Catalunya, Barcelona', km: 0.3 },
      { label: 'Estació Plaça de Catalunya, Barcelona', km: 0.5 },
    ];

    expect(
      rankByTextMatch(
        places,
        'pl catalunya',
        (place) => place.label,
        (a, b) => a.km - b.km,
      ).map((place) => place.km),
    ).toEqual([0.5, 23, 0.3]);
  });
});
