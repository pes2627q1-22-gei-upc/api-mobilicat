/**
 * Groups items by agencyId: the `{ [agencyId]: T[] }` shape of the routes
 * without :agencyId. Agencies without items are left out.
 */
export function groupByAgency<T extends { agencyId: string }>(
  items: readonly T[],
): Record<string, T[]> {
  const groups: Record<string, T[]> = {};
  for (const item of items) {
    (groups[item.agencyId] ??= []).push(item);
  }
  return groups;
}
