/** Merges duplicate barcodes and groups variants into drinks (D-02). */
import { isUsableImage } from './images';
import { levenshtein } from './normalize/text';
import type { BrandRef, CatalogVariant, PipelineImage, ProductRecord } from './types';
import { perCan } from './normalize/nutrition';

function completeness(r: ProductRecord): number {
  return (
    (r.image ? 4 : 0) +
    (r.caffeineMgPer100Ml !== null ? 2 : 0) +
    (r.sugarGPer100Ml !== null ? 2 : 0) +
    (r.sizeMl !== null ? 1 : 0) +
    (r.flavor !== 'Original' ? 1 : 0)
  );
}

export interface MergeResult {
  records: ProductRecord[];
  /** GTIN → OFF codes that collapsed onto it (e.g. a 12-digit and a 13-digit entry). */
  merged: Map<string, string[]>;
}

/** One record per GTIN-14: keeps the most complete one, unions countries and sums scans. */
export function mergeDuplicates(records: ProductRecord[]): MergeResult {
  const byGtin = new Map<string, ProductRecord[]>();
  for (const r of records) byGtin.set(r.gtin, [...(byGtin.get(r.gtin) ?? []), r]);
  const merged = new Map<string, string[]>();
  const out: ProductRecord[] = [];
  for (const [gtin, group] of byGtin) {
    const best = [...group].sort((a, b) => completeness(b) - completeness(a))[0]!;
    if (group.length > 1) merged.set(gtin, group.map((r) => r.offCode));
    out.push({
      ...best,
      countries: [...new Set(group.flatMap((r) => r.countries))].sort(),
      countryCount: Math.max(...group.map((r) => r.countryCount)),
      uniqueScans: group.reduce((sum, r) => sum + r.uniqueScans, 0),
      obsolete: group.every((r) => r.obsolete),
      cleanup: [...new Set(group.flatMap((r) => r.cleanup))],
    });
  }
  return { records: out, merged };
}

export function drinkKey(brandKey: string, flavorKey: string, sugarFree: boolean): string {
  return `${brandKey}|${flavorKey || 'original'}|${sugarFree ? 'sf' : 'reg'}`;
}

/** A drink before tagging: its variants' records plus derived fields. */
export interface DrinkGroup {
  key: string;
  brand: BrandRef;
  flavor: string;
  sugarFree: boolean;
  records: ProductRecord[];
  regions: string[];
  image: PipelineImage | null;
}

function mostCommon(values: string[]): string {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]![0];
}

/** One display name per brand across all its drinks: the most common spelling, preferring mixed case. */
function preferredName(names: string[]): string {
  const mixed = names.filter((n) => n !== n.toLowerCase() && n !== n.toUpperCase());
  return mostCommon(mixed.length > 0 ? mixed : names);
}

/** Prefers a usable single-can US photo, then the largest. */
function bestImage(records: ProductRecord[]): PipelineImage | null {
  const scored = records
    .filter((r) => r.image !== null)
    .map((r) => ({
      image: r.image!,
      score: (isUsableImage(r.image) ? 1e7 : 0) + (r.packCount === 1 ? 1e6 : 0) + (r.countries.includes('US') ? 1e5 : 0) +
        Math.min(r.image!.width, r.image!.height),
    }))
    .sort((a, b) => b.score - a.score);
  return scored[0]?.image ?? null;
}

/**
 * A barcode with no sugar signal at all takes the sugar-free status most of its
 * brand + flavor siblings have, so missing data doesn't split one drink in two.
 */
export function resolveUnknownSugar(records: ProductRecord[]): ProductRecord[] {
  const byFlavor = new Map<string, ProductRecord[]>();
  for (const r of records) {
    const k = `${r.brand?.key}|${r.flavorKey}`;
    byFlavor.set(k, [...(byFlavor.get(k) ?? []), r]);
  }
  return records.map((r) => {
    if (r.sugarFreeKnown) return r;
    const known = byFlavor.get(`${r.brand?.key}|${r.flavorKey}`)!.filter((s) => s.sugarFreeKnown);
    const sf = known.filter((s) => s.sugarFree).length;
    return { ...r, sugarFree: known.length > 0 && sf > known.length - sf };
  });
}

export function groupDrinks(input: ProductRecord[]): DrinkGroup[] {
  const records = resolveUnknownSugar(input.filter((r) => r.brand !== null));
  const brandNames = new Map<string, string[]>();
  for (const r of records) brandNames.set(r.brand!.key, [...(brandNames.get(r.brand!.key) ?? []), r.brand!.name]);
  const groups = new Map<string, ProductRecord[]>();
  for (const r of records) {
    const key = drinkKey(r.brand!.key, r.flavorKey, r.sugarFree);
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.entries()]
    .map(([key, rs]) => ({
      key,
      brand: { key: rs[0]!.brand!.key, name: preferredName(brandNames.get(rs[0]!.brand!.key)!) },
      flavor: mostCommon(rs.map((r) => r.flavor)),
      sugarFree: rs[0]!.sugarFree,
      records: rs,
      regions: [...new Set(rs.flatMap((r) => r.countries))].sort(),
      image: bestImage(rs),
    }))
    .sort((a, b) => a.key.localeCompare(b.key));
}

export function toVariant(r: ProductRecord, key: string): CatalogVariant {
  return {
    gtin: r.gtin,
    drinkKey: key,
    offCode: r.offCode,
    sizeMl: r.sizeMl,
    packCount: r.packCount,
    countries: r.countries,
    caffeineMg: perCan(r.caffeineMgPer100Ml, r.sizeMl),
    sugarG: perCan(r.sugarGPer100Ml, r.sizeMl, 1),
    caffeineMgPer100Ml: r.caffeineMgPer100Ml,
    sugarGPer100Ml: r.sugarGPer100Ml,
  };
}

// ---------------------------------------------------------------- Grouping problems

export interface NearDuplicate {
  brandKey: string;
  a: string;
  b: string;
}

/** Flavors within one brand (and sugar-free status) whose keys differ by 1-2 edits: likely typos split into two drinks. */
export function findNearDuplicates(groups: DrinkGroup[]): NearDuplicate[] {
  const byBrand = new Map<string, DrinkGroup[]>();
  for (const g of groups) {
    const k = `${g.brand.key}|${g.sugarFree}`;
    byBrand.set(k, [...(byBrand.get(k) ?? []), g]);
  }
  const out: NearDuplicate[] = [];
  for (const list of byBrand.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i]!;
        const b = list[j]!;
        const ka = a.records[0]!.flavorKey;
        const kb = b.records[0]!.flavorKey;
        if (Math.min(ka.length, kb.length) < 5) continue;
        if (levenshtein(ka, kb) <= 2) out.push({ brandKey: a.brand.key, a: a.flavor, b: b.flavor });
      }
    }
  }
  return out;
}

/** Drinks whose variants disagree on caffeine per 100 ml by more than 2x: probably two drinks grouped as one. */
export function findCaffeineSpread(groups: DrinkGroup[]): DrinkGroup[] {
  return groups.filter((g) => {
    const values = g.records.map((r) => r.caffeineMgPer100Ml).filter((v): v is number => v !== null && v > 0);
    return values.length >= 2 && Math.max(...values) > 2 * Math.min(...values);
  });
}
