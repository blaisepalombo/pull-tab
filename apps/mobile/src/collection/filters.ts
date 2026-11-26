import { RARITIES, type Brand, type CollectionEntry, type Drink, type Id } from '@app/shared/types';
import type { LogHistory } from '../data/collection/CollectionStore';

export type StatusFilter = 'all' | 'logged' | 'missing' | 'rare';

export type SortOrder = 'recent' | 'rating' | 'rarity' | 'name' | 'mostLogged';

export const SORTS: { value: SortOrder; label: string }[] = [
  { value: 'recent', label: 'Recently logged' },
  { value: 'rating', label: 'Top rated' },
  { value: 'rarity', label: 'Rarity' },
  { value: 'name', label: 'Name' },
  { value: 'mostLogged', label: 'Most logged' },
];

export interface CollectionFilter {
  status: StatusFilter;
  /** Null shows every brand. */
  brandId: Id | null;
  sort: SortOrder;
}

export const defaultFilter: CollectionFilter = { status: 'all', brandId: null, sort: 'recent' };

/** "Rare" is every tier above common (D-09). */
export function isRare(drink: Drink): boolean {
  return drink.rarity !== 'common';
}

export function applyFilter(
  drinks: readonly Drink[],
  entries: ReadonlyMap<Id, CollectionEntry>,
  filter: Pick<CollectionFilter, 'status' | 'brandId'>,
): Drink[] {
  return drinks.filter((d) => {
    if (filter.brandId && d.brandId !== filter.brandId) return false;
    if (filter.status === 'logged') return entries.has(d.id);
    if (filter.status === 'missing') return !entries.has(d.id);
    if (filter.status === 'rare') return isRare(d);
    return true;
  });
}

export interface SortContext {
  entries: ReadonlyMap<Id, CollectionEntry>;
  /** Private per-drink log history (D-12 exception): ordering only, never displayed. */
  history: ReadonlyMap<Id, LogHistory>;
  brand: (id: Id) => Brand | undefined;
}

/**
 * Orders the grid. Logged drinks come first for the sorts that depend on your logs
 * (recent, rating, most logged); drinks not yet found follow in catalog order. Ties
 * always fall back to the catalog number, so the order is stable.
 */
export function sortDrinks(drinks: readonly Drink[], sort: SortOrder, ctx: SortContext): Drink[] {
  const byNumber = (a: Drink, b: Drink) => a.catalogNumber - b.catalogNumber;
  const loggedFirst = (a: Drink, b: Drink) => Number(ctx.entries.has(b.id)) - Number(ctx.entries.has(a.id));
  const compare: Record<SortOrder, (a: Drink, b: Drink) => number> = {
    recent: (a, b) => loggedFirst(a, b) || lastLogged(b, ctx) - lastLogged(a, ctx),
    rating: (a, b) => loggedFirst(a, b) || (ctx.entries.get(b.id)?.rating ?? 0) - (ctx.entries.get(a.id)?.rating ?? 0),
    rarity: (a, b) => RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity),
    name: (a, b) => displayName(a, ctx).localeCompare(displayName(b, ctx)),
    mostLogged: (a, b) => loggedFirst(a, b) || (ctx.history.get(b.id)?.count ?? 0) - (ctx.history.get(a.id)?.count ?? 0),
  };
  return [...drinks].sort((a, b) => compare[sort](a, b) || byNumber(a, b));
}

function lastLogged(d: Drink, ctx: SortContext): number {
  const iso = ctx.history.get(d.id)?.lastLoggedAt ?? ctx.entries.get(d.id)?.firstLoggedAt;
  const ms = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(ms) ? 0 : ms;
}

function displayName(d: Drink, ctx: SortContext): string {
  return `${ctx.brand(d.brandId)?.name ?? ''} ${d.flavor}`.toLowerCase();
}

export interface Completion {
  logged: number;
  total: number;
}

/** How many of `drinks` are in the collection. Entries for drinks outside the list are ignored. */
export function completion(drinks: readonly Drink[], entries: ReadonlyMap<Id, CollectionEntry>): Completion {
  return { logged: drinks.filter((d) => entries.has(d.id)).length, total: drinks.length };
}
