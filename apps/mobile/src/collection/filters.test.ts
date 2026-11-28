import type { CollectionEntry, Drink } from '@app/shared/types';
import { demoCatalog } from '../data/seed/demoCatalog';
import { applyFilter, completion, SORTS } from './filters';

const drinks: Drink[] = demoCatalog.drinks.filter((d) => d.regions.includes('US'));
const [a, b] = drinks as [Drink, Drink];

function entry(d: Drink): CollectionEntry {
  return { drinkId: d.id, firstLoggedAt: '', firstVariantGtin: '' as never, averageRating: null, lastLog: null, updatedAt: '' };
}
const entries = new Map([[a.id, entry(a)], [b.id, entry(b)]]);

describe('collection filters', () => {
  it('All keeps everything', () => {
    expect(applyFilter(drinks, entries, { status: 'all', brandId: null })).toHaveLength(drinks.length);
  });

  it('Missing hides logged drinks', () => {
    const missing = applyFilter(drinks, entries, { status: 'missing', brandId: null });
    expect(missing).toHaveLength(drinks.length - 2);
    expect(missing.some((d) => entries.has(d.id))).toBe(false);
  });

  it('has no rarity filter or sort (D-33)', () => {
    expect(SORTS.map((s) => s.value)).toEqual(['recent', 'rating', 'name', 'mostLogged']);
    expect(drinks.some((d) => 'rarity' in d)).toBe(false);
  });

  it('combines a brand with a status', () => {
    const result = applyFilter(drinks, entries, { status: 'missing', brandId: a.brandId });
    expect(result.every((d) => d.brandId === a.brandId && !entries.has(d.id))).toBe(true);
  });
});

describe('completion', () => {
  it('counts logged drinks in the list only', () => {
    const stray = new Map(entries).set('not-in-catalog', entry({ ...a, id: 'not-in-catalog' }));
    expect(completion(drinks, stray)).toEqual({ logged: 2, total: drinks.length });
  });

  it('handles an empty catalog', () => {
    expect(completion([], entries)).toEqual({ logged: 0, total: 0 });
  });
});
