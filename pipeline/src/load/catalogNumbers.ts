/**
 * Stable ids and catalog numbers (D-02). Assigned once and kept in the committed
 * `pipeline/catalog-numbers.json`, so a re-run gives every drink the same id and number.
 * A drink that leaves the catalog keeps its entry, marked retired: its number is never reused.
 */
import { randomUUID } from 'node:crypto';
import type { CatalogBrand, CatalogDrink } from '../types';

export interface DrinkNumber {
  id: string;
  catalogNumber: number;
  /** Set when the drink is no longer in the catalog. The number stays taken. */
  retired?: true;
}

export interface NumberFile {
  version: 1;
  /** Next catalog number to hand out. Only ever grows. */
  next: number;
  brands: Record<string, { id: string }>;
  drinks: Record<string, DrinkNumber>;
}

export function emptyNumberFile(): NumberFile {
  return { version: 1, next: 1, brands: {}, drinks: {} };
}

const byName = (a: string, b: string) => a.localeCompare(b, 'en', { sensitivity: 'base' });

/**
 * Adds ids and numbers for brands and drinks not yet in `file`, ordered by brand name,
 * then flavor, then regular before sugar-free. Existing entries never change, except
 * that drinks missing from the catalog are marked retired and returning ones un-retired.
 */
export function assignNumbers(
  file: NumberFile,
  brands: CatalogBrand[],
  drinks: CatalogDrink[],
  newId: () => string = randomUUID,
): NumberFile {
  const out: NumberFile = {
    version: 1,
    next: file.next,
    brands: { ...file.brands },
    drinks: Object.fromEntries(Object.entries(file.drinks).map(([k, v]) => [k, { ...v }])),
  };
  const brandName = new Map(brands.map((b) => [b.key, b.name]));

  for (const b of [...brands].sort((x, y) => byName(x.name, y.name))) {
    out.brands[b.key] ??= { id: newId() };
  }

  const fresh = drinks
    .filter((d) => out.drinks[d.key] === undefined)
    .sort(
      (x, y) =>
        byName(brandName.get(x.brandKey) ?? x.brandKey, brandName.get(y.brandKey) ?? y.brandKey) ||
        byName(x.flavor, y.flavor) ||
        Number(x.sugarFree) - Number(y.sugarFree) ||
        x.key.localeCompare(y.key),
    );
  for (const d of fresh) out.drinks[d.key] = { id: newId(), catalogNumber: out.next++ };

  const present = new Set(drinks.map((d) => d.key));
  for (const [key, entry] of Object.entries(out.drinks)) {
    if (present.has(key)) delete entry.retired;
    else entry.retired = true;
  }
  return out;
}

/** Keys sorted so the committed file diffs cleanly. */
export function serializeNumberFile(file: NumberFile): string {
  const sorted = (r: Record<string, unknown>) => Object.fromEntries(Object.entries(r).sort(([a], [b]) => a.localeCompare(b)));
  return `${JSON.stringify({ version: file.version, next: file.next, brands: sorted(file.brands), drinks: sorted(file.drinks) }, null, 2)}\n`;
}
