/**
 * Stable ids and catalog numbers (D-02). Assigned once and kept in the committed
 * `pipeline/catalog-numbers.json`, so a re-run gives every drink the same id and number.
 * A drink that leaves the catalog keeps its entry, marked retired: its number is never reused.
 */
import { randomUUID } from 'node:crypto';
import { slugify } from '../normalize/text';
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
  /** A brand's slug is assigned once with its id, so a new brand with the same name can't take it. */
  brands: Record<string, { id: string; slug: string }>;
  drinks: Record<string, DrinkNumber>;
}

/** The pipeline's numbers stay at or below this; the API hands out 10001 and up (D-38). */
export const PIPELINE_MAX_NUMBER = 10000;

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

  const taken = new Set(Object.values(out.brands).map((b) => b.slug));
  for (const b of [...brands].sort((x, y) => byName(x.name, y.name) || x.key.localeCompare(y.key))) {
    if (out.brands[b.key]) continue;
    const base = slugify(b.name) || b.key;
    let slug = base;
    for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
    taken.add(slug);
    out.brands[b.key] = { id: newId(), slug };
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
  if (out.next > PIPELINE_MAX_NUMBER + 1) throw new Error(`Pipeline catalog numbers ran past ${PIPELINE_MAX_NUMBER}; 10001 and up belong to the API (D-38)`);

  const present = new Set(drinks.map((d) => d.key));
  for (const [key, entry] of Object.entries(out.drinks)) {
    if (present.has(key)) delete entry.retired;
    else entry.retired = true;
  }
  return out;
}

/**
 * Parses and checks a committed numbers file. Throws on anything malformed (a merge
 * conflict, a duplicate number) rather than starting over, which would renumber every drink.
 */
export function parseNumberFile(text: string): NumberFile {
  const file = JSON.parse(text) as NumberFile;
  if (file.version !== 1) throw new Error(`catalog-numbers.json: unknown version ${String(file.version)}`);
  const drinks = Object.values(file.drinks ?? {});
  const brands = Object.values(file.brands ?? {});
  const numbers = drinks.map((d) => d.catalogNumber);
  const unique = (values: unknown[]) => new Set(values).size === values.length;
  if (!numbers.every((n) => Number.isSafeInteger(n) && n > 0) || !unique(numbers)) {
    throw new Error('catalog-numbers.json: catalog numbers must be unique positive integers');
  }
  if (!unique(drinks.map((d) => d.id)) || !unique(brands.map((b) => b.id)) || !unique(brands.map((b) => b.slug))) {
    throw new Error('catalog-numbers.json: duplicate id or slug');
  }
  if (!brands.every((b) => typeof b.slug === 'string' && b.slug.length > 0)) throw new Error('catalog-numbers.json: brand without a slug');
  if (!(file.next > Math.max(0, ...numbers))) throw new Error('catalog-numbers.json: next must be above every catalog number');
  // Numbers from 10001 up belong to the API (live imports and quick-adds, D-38).
  if (file.next > PIPELINE_MAX_NUMBER + 1) throw new Error(`catalog-numbers.json: pipeline numbers must stay at or below ${PIPELINE_MAX_NUMBER} (D-38)`);
  return file;
}

/** Keys sorted so the committed file diffs cleanly. */
export function serializeNumberFile(file: NumberFile): string {
  const sorted = (r: Record<string, unknown>) => Object.fromEntries(Object.entries(r).sort(([a], [b]) => a.localeCompare(b)));
  return `${JSON.stringify({ version: file.version, next: file.next, brands: sorted(file.brands), drinks: sorted(file.drinks) }, null, 2)}\n`;
}
