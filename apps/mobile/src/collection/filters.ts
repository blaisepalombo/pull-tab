import type { CollectionEntry, Drink, Id } from '@app/shared/types';

export type StatusFilter = 'all' | 'missing' | 'rare';

export interface CollectionFilter {
  status: StatusFilter;
  /** Null shows every brand. */
  brandId: Id | null;
}

export const defaultFilter: CollectionFilter = { status: 'all', brandId: null };

/** "Rare" is every tier above common (D-09). */
export function isRare(drink: Drink): boolean {
  return drink.rarity !== 'common';
}

export function applyFilter(
  drinks: readonly Drink[],
  entries: ReadonlyMap<Id, CollectionEntry>,
  filter: CollectionFilter,
): Drink[] {
  return drinks.filter((d) => {
    if (filter.brandId && d.brandId !== filter.brandId) return false;
    if (filter.status === 'missing') return !entries.has(d.id);
    if (filter.status === 'rare') return isRare(d);
    return true;
  });
}

export interface Completion {
  logged: number;
  total: number;
}

/** How many of `drinks` are in the collection. Entries for drinks outside the list are ignored. */
export function completion(drinks: readonly Drink[], entries: ReadonlyMap<Id, CollectionEntry>): Completion {
  return { logged: drinks.filter((d) => entries.has(d.id)).length, total: drinks.length };
}
