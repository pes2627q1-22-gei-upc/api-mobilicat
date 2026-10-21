/**
 * Groups items by agencyId: the `{ [agencyId]: T[] }` shape of the routes
 * without :agencyId. Agencies without items are left out.
 */
export function groupByAgency<T extends { agencyId: string }>(
  _items: readonly T[],
): Record<string, T[]> {
  throw new Error('Not implemented');
}
