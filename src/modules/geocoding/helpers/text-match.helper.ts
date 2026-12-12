const DIACRITICS = /\p{M}+/gu;
const NOT_A_WORD = /[^\p{L}\p{N}]+/u;

/** Lowercase words without accents: `Plaça de Catalunya` → placa, de, catalunya. */
export function toWords(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(DIACRITICS, '')
    .toLowerCase()
    .split(NOT_A_WORD)
    .filter((word) => word !== '');
}

// Articles and prepositions in Catalan and Spanish place names: they match
// almost anything (`de` in `Barri de l'Estació`), so they do not count
const STOP_WORDS = new Set([
  'a',
  'al',
  'd',
  'de',
  'del',
  'dels',
  'el',
  'els',
  'en',
  'i',
  'l',
  'la',
  'las',
  'les',
  'lo',
  'los',
  'per',
  's',
  'y',
]);

/**
 * Words of the query that count for the score: all but the stop words,
 * unless the query has nothing else.
 */
function queryWordsOf(query: string): string[] {
  const words = toWords(query);
  const meaningful = words.filter((word) => !STOP_WORDS.has(word));
  return meaningful.length > 0 ? meaningful : words;
}

/**
 * Share of the words of the query that start a word of the text, from 0 to 1.
 * `pl catalunya` against `Estació Plaça de Catalunya` is 1, against `Metro
 * Catalunya` 0.5. The last word is often half typed, hence the prefix. Stop
 * words (`de`, `la`, `i`...) are left out of the query.
 */
export function textMatchScore(query: string, text: string): number {
  const queryWords = queryWordsOf(query);
  if (queryWords.length === 0) return 0;
  const words = toWords(text);
  const matched = queryWords.filter((queryWord) =>
    words.some((word) => word.startsWith(queryWord)),
  ).length;
  return matched / queryWords.length;
}

/**
 * Sorts by textMatchScore against `labelOf(item)`, best first. Items with
 * the same score are ordered by `tieBreak`, and keep the order they came in
 * without it (the sort is stable).
 */
export function rankByTextMatch<T>(
  items: readonly T[],
  query: string,
  labelOf: (item: T) => string,
  tieBreak?: (a: T, b: T) => number,
): T[] {
  return items
    .map((item) => ({ item, score: textMatchScore(query, labelOf(item)) }))
    .sort((a, b) => b.score - a.score || (tieBreak?.(a.item, b.item) ?? 0))
    .map(({ item }) => item);
}
