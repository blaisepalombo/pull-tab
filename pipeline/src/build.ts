/** Raw OFF products → normalized, grouped catalog. Pure: no I/O. */
import { groupDrinks, mergeDuplicates, toVariant, type DrinkGroup } from './group';
import { toProductRecord, type ProductResult } from './product';
import type { Catalog, CatalogBrand, ProductRecord } from './types';

export type Ambiguous = Extract<ProductResult, { kind: 'ambiguous' }>;
export type Rejected = Extract<ProductResult, { kind: 'rejected' }>;

export interface Normalized {
  /** Unique OFF products read (by OFF code). */
  inputCount: number;
  records: ProductRecord[];
  ambiguous: Ambiguous[];
  rejected: Rejected[];
  /** GTIN → OFF codes merged into it. */
  merged: Map<string, string[]>;
  groups: DrinkGroup[];
}

function uniqueByCode(raw: unknown[]): unknown[] {
  const seen = new Map<string, unknown>();
  for (const p of raw) {
    const code = typeof p === 'object' && p !== null && 'code' in p ? String(p.code) : '';
    if (!seen.has(code)) seen.set(code, p);
  }
  return [...seen.values()];
}

export function normalizeAll(raw: unknown[]): Normalized {
  const products = uniqueByCode(raw);
  const ok: ProductRecord[] = [];
  const ambiguous: Ambiguous[] = [];
  const rejected: Rejected[] = [];
  for (const p of products) {
    const result = toProductRecord(p);
    if (result.kind === 'ok') ok.push(result.record);
    else if (result.kind === 'ambiguous') ambiguous.push(result);
    else rejected.push(result);
  }
  const { records, merged } = mergeDuplicates(ok);
  return { inputCount: products.length, records, ambiguous, rejected, merged, groups: groupDrinks(records) };
}

/** Drinks with at least one barcode sold in `region`, or every drink when region is null. */
export function groupsInRegion(groups: DrinkGroup[], region: string | null): DrinkGroup[] {
  return region === null ? groups : groups.filter((g) => g.regions.includes(region));
}

/** Catalog for a set of drinks. Tags are facts from the data only, never guessed (D-33). */
export function toCatalog(groups: DrinkGroup[]): Catalog {
  const brandCounts = new Map<string, CatalogBrand>();
  for (const g of groups) {
    const b = brandCounts.get(g.brand.key) ?? { key: g.brand.key, name: g.brand.name, drinkCount: 0 };
    b.drinkCount++;
    brandCounts.set(g.brand.key, b);
  }
  return {
    brands: [...brandCounts.values()].sort((a, b) => a.key.localeCompare(b.key)),
    drinks: groups.map((g) => ({
      key: g.key,
      brandKey: g.brand.key,
      line: null,
      flavor: g.flavor,
      sugarFree: g.sugarFree,
      regions: g.regions,
      status: g.records.every((r) => r.obsolete) ? ('discontinued' as const) : ('active' as const),
      limitedEdition: g.records.some((r) => r.limitedEdition),
      image: g.image,
      source: 'openfoodfacts' as const,
    })),
    variants: groups.flatMap((g) => g.records.map((r) => toVariant(r, g.key))).sort((a, b) => a.gtin.localeCompare(b.gtin)),
  };
}
