/** Numbers for the catalog report, for one scope (all regions or one region). */
import { RARITIES, type Rarity } from '@app/shared/types';
import type { Normalized } from './build';
import { findCaffeineSpread, findNearDuplicates, type DrinkGroup, type NearDuplicate } from './group';
import { isUsableImage } from './images';
import type { Catalog, ProductRecord } from './types';

export interface BrandStat {
  name: string;
  drinks: number;
  barcodes: number;
}

export interface Example {
  brand: string;
  text: string;
}

export interface ScopeStats {
  label: string;
  offProducts: number;
  rejected: Record<string, number>;
  ambiguous: number;
  drinks: number;
  brands: number;
  barcodes: number;
  sugarFreeDrinks: number;
  multipackBarcodes: number;
  pct: {
    drinksWithCaffeine: number;
    drinksWithSugar: number;
    drinksWithAnyFrontImage: number;
    drinksWithUsableImage: number;
    drinksLaunchReady: number;
    barcodesWithSize: number;
    barcodesWithCaffeine: number;
  };
  brandsWithThreePlusDrinks: number;
  singleBarcodeBrands: number;
  topBrands: BrandStat[];
  rarity: Record<Rarity, number>;
  rarityNearBoundary: number;
  problems: {
    nearDuplicates: NearDuplicate[];
    caffeineSpread: Example[];
    sugarFreeConflicts: Example[];
    originalCatchAll: Example[];
    caffeineImplausible: number;
    unknownSize: number;
    oddSizes: number;
  };
  imageUploaders: { name: string; drinks: number }[];
}

function pct(n: number, total: number): number {
  return total === 0 ? 0 : Math.round((n / total) * 1000) / 10;
}

function some(g: DrinkGroup, test: (r: ProductRecord) => boolean): boolean {
  return g.records.some(test);
}

function countBy<T>(items: T[], key: (t: T) => string): Map<string, number> {
  const m = new Map<string, number>();
  for (const i of items) m.set(key(i), (m.get(key(i)) ?? 0) + 1);
  return m;
}

export function computeStats(label: string, region: string | null, n: Normalized, groups: DrinkGroup[], catalog: Catalog): ScopeStats {
  const inScope = (countries: string[]) => region === null || countries.includes(region);
  const records = groups.flatMap((g) => g.records);
  const rejected = n.rejected.filter((r) => inScope(r.countries));
  const ambiguous = n.ambiguous.filter((a) => inScope(a.countries));
  const brandName = new Map(groups.map((g) => [g.brand.key, g.brand.name]));

  const brandStats = new Map<string, BrandStat>();
  for (const g of groups) {
    const s = brandStats.get(g.brand.key) ?? { name: g.brand.name, drinks: 0, barcodes: 0 };
    s.drinks++;
    s.barcodes += g.records.length;
    brandStats.set(g.brand.key, s);
  }
  const brandList = [...brandStats.values()].sort((a, b) => b.drinks - a.drinks || b.barcodes - a.barcodes || a.name.localeCompare(b.name));

  const rarity = Object.fromEntries(RARITIES.map((t) => [t, 0])) as Record<Rarity, number>;
  for (const d of catalog.drinks) rarity[d.rarity.tier]++;

  const hasCaffeine = (g: DrinkGroup) => some(g, (r) => r.caffeineMgPer100Ml !== null);
  const hasUsableImage = (g: DrinkGroup) => isUsableImage(g.image);
  const uploaders = countBy(
    groups.filter((g) => g.image !== null),
    (g) => g.image!.author,
  );

  return {
    label,
    offProducts: records.length + rejected.length + ambiguous.length,
    rejected: Object.fromEntries(countBy(rejected, (r) => r.reason)),
    ambiguous: ambiguous.length,
    drinks: groups.length,
    brands: brandStats.size,
    barcodes: records.length,
    sugarFreeDrinks: groups.filter((g) => g.sugarFree).length,
    multipackBarcodes: records.filter((r) => r.packCount > 1).length,
    pct: {
      drinksWithCaffeine: pct(groups.filter(hasCaffeine).length, groups.length),
      drinksWithSugar: pct(groups.filter((g) => some(g, (r) => r.sugarGPer100Ml !== null)).length, groups.length),
      drinksWithAnyFrontImage: pct(groups.filter((g) => g.image !== null).length, groups.length),
      drinksWithUsableImage: pct(groups.filter(hasUsableImage).length, groups.length),
      drinksLaunchReady: pct(groups.filter((g) => hasCaffeine(g) && hasUsableImage(g)).length, groups.length),
      barcodesWithSize: pct(records.filter((r) => r.sizeMl !== null).length, records.length),
      barcodesWithCaffeine: pct(records.filter((r) => r.caffeineMgPer100Ml !== null).length, records.length),
    },
    brandsWithThreePlusDrinks: brandList.filter((b) => b.drinks >= 3).length,
    singleBarcodeBrands: brandList.filter((b) => b.barcodes === 1).length,
    topBrands: brandList.slice(0, 20),
    rarity,
    rarityNearBoundary: catalog.drinks.filter((d) => d.rarity.nearBoundary).length,
    problems: {
      nearDuplicates: findNearDuplicates(groups).map((d) => ({ ...d, brandKey: brandName.get(d.brandKey) ?? d.brandKey })),
      caffeineSpread: findCaffeineSpread(groups).map((g) => ({
        brand: g.brand.name,
        text: `${g.flavor}${g.sugarFree ? ' (sugar-free)' : ''}: ${g.records.map((r) => r.caffeineMgPer100Ml ?? '?').join(', ')} mg/100 ml`,
      })),
      sugarFreeConflicts: records
        .filter((r) => r.sugarFreeConflict)
        .map((r) => ({ brand: r.brand?.name ?? '?', text: `${r.productName} (${Math.round((r.sugarGPer100Ml ?? 0) * 10) / 10} g sugar/100 ml)` })),
      originalCatchAll: groups
        .filter((g) => g.flavor === 'Original' && g.records.length >= 4)
        .map((g) => ({ brand: g.brand.name, text: `${g.records.length} barcodes: ${[...new Set(g.records.map((r) => r.productName))].slice(0, 4).join(' / ')}` })),
      caffeineImplausible: records.filter((r) => r.caffeineImplausible).length,
      unknownSize: records.filter((r) => r.sizeMl === null).length,
      oddSizes: records.filter((r) => r.sizeMl !== null && (r.sizeMl < 100 || r.sizeMl > 1000)).length,
    },
    imageUploaders: [...uploaders.entries()]
      .map(([name, drinks]) => ({ name, drinks }))
      .sort((a, b) => b.drinks - a.drinks)
      .slice(0, 8),
  };
}
