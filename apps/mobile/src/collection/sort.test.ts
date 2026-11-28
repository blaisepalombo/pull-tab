import type { CollectionEntry, Drink } from '@app/shared/types';
import type { LogHistory } from '../data/collection/CollectionStore';
import { demoCatalog, demoDrinkId } from '../data/seed/demoCatalog';
import { applyFilter, sortDrinks, type SortContext } from './filters';

const drinks: Drink[] = demoCatalog.drinks.filter((d) => d.regions.includes('US'));
const brandOf = (id: string) => demoCatalog.brands.find((b) => b.id === id);
const id = demoDrinkId;

const averages = new Map<string, number>();
function entry(no: number, firstLoggedAt: string, average: number | null = null): [string, CollectionEntry] {
  if (average !== null) averages.set(id(no), average);
  return [id(no), { drinkId: id(no), firstLoggedAt, firstVariantGtin: '' as never, averageRating: average, lastLog: null, updatedAt: firstLoggedAt }];
}

const entries = new Map([entry(412, '2026-11-01T00:00:00Z', 3), entry(533, '2026-11-05T00:00:00Z', 5), entry(88, '2026-11-03T00:00:00Z')]);
const history = new Map<string, LogHistory>([
  [id(412), { count: 7, lastLoggedAt: '2026-11-20T00:00:00Z' }],
  [id(533), { count: 2, lastLoggedAt: '2026-11-06T00:00:00Z' }],
  [id(88), { count: 1, lastLoggedAt: '2026-11-03T00:00:00Z' }],
]);
const ctx: SortContext = { entries, history, brand: brandOf, average: (drinkId) => averages.get(drinkId) ?? null };
const numbers = (list: Drink[]) => list.map((d) => d.catalogNumber);

describe('sortDrinks', () => {
  it('Recently logged: by last log, newest first, then missing drinks in catalog order', () => {
    const sorted = numbers(sortDrinks(drinks, 'recent', ctx));
    expect(sorted.slice(0, 3)).toEqual([412, 533, 88]);
    const rest = sorted.slice(3);
    expect(rest).toEqual([...rest].sort((x, y) => x - y));
  });

  it('Top rated: highest rating first, unrated logged drinks next, then missing', () => {
    expect(numbers(sortDrinks(drinks, 'rating', ctx)).slice(0, 3)).toEqual([533, 412, 88]);
  });

  it('Most logged: by your private log count (D-12 exception)', () => {
    expect(numbers(sortDrinks(drinks, 'mostLogged', ctx)).slice(0, 3)).toEqual([412, 533, 88]);
  });

  it('Name: by brand then flavor', () => {
    const names = sortDrinks(drinks, 'name', ctx).map((d) => `${brandOf(d.brandId)?.name} ${d.flavor}`.toLowerCase());
    expect(names).toEqual([...names].sort((x, y) => x.localeCompare(y)));
  });

  it('does not change the input', () => {
    const before = numbers(drinks);
    sortDrinks(drinks, 'name', ctx);
    expect(numbers(drinks)).toEqual(before);
  });
});

describe('Logged filter', () => {
  it('keeps only drinks in the collection', () => {
    expect(numbers(applyFilter(drinks, entries, { status: 'logged', brandId: null })).sort()).toEqual([88, 412, 533].sort());
  });
});
