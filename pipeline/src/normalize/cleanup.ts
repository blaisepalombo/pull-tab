/**
 * Catalog cleanup (#40): foreign or generic product names, implausible nutrition, and products
 * whose US tag is stray. Each rule is small and records what it did, so the report can list it.
 */
import { fold } from './text';

export type CleanupAction =
  | 'name_rederived'
  | 'generic_name'
  | 'caffeine_fixed'
  | 'caffeine_nulled'
  | 'sugar_fixed'
  | 'sugar_nulled'
  | 'us_tag_dropped';

// ---------------------------------------------------------------- Names

/**
 * Generic "energy drink" and package words in the languages OFF products in the US set come in
 * (matched on accent-folded text): Czech/Slovak, Polish, Spanish/Portuguese, French, German,
 * Italian, Hungarian, Dutch and Nordic.
 */
export const FOREIGN_GENERIC =
  /\b(energetick[ya]|napoje?|plechovka|vratna|zaloha|puszka|bebidas?|energeticas?|energeticos?|refrigerante|lata|boissons?|energisantes?|canette|cafeine|energie|energiegetranke?|getranke?|pfand|bevanda|energetica|energiaital|energiedrankje|drankje|energidryck|energidrikk)\b/gi;

export function hasForeignGenericWords(name: string): boolean {
  FOREIGN_GENERIC.lastIndex = 0;
  return FOREIGN_GENERIC.test(fold(name));
}

/**
 * Picks the product name to derive the flavor from: the first OFF name field that isn't a
 * foreign generic description. Falls back to the first name, flagged.
 */
export function chooseName(names: (string | undefined)[]): { name: string; actions: CleanupAction[] } {
  const present = names.map((n) => (n ?? '').trim()).filter((n) => n.length > 0);
  const first = present[0] ?? '';
  if (!hasForeignGenericWords(first)) return { name: first, actions: [] };
  const better = present.find((n) => !hasForeignGenericWords(n));
  return better ? { name: better, actions: ['name_rederived'] } : { name: first, actions: [] };
}

// ---------------------------------------------------------------- Nutrition (D-30)

export const PLAUSIBLE = {
  /** No single can carries more than this much caffeine (Bang, Reign: 300 mg; shots: ~230 mg). */
  maxCaffeinePerCanMg: 400,
  /** A per-100 ml value this large is really a per-can amount entered in the wrong field. */
  minPerCanCaffeineMg: 80,
  /** Energy drinks top out around 15 g sugar per 100 ml. */
  maxSugarPer100: 16,
};

export interface Fixed {
  value: number | null;
  action: CleanupAction | null;
}

/** Caffeine per 100 ml: kept, recovered from a per-can value entered as per 100 ml, or nulled. */
export function fixCaffeine(per100: number | null, sizeMl: number | null): Fixed {
  if (per100 === null || sizeMl === null || (per100 * sizeMl) / 100 <= PLAUSIBLE.maxCaffeinePerCanMg) return { value: per100, action: null };
  if (per100 >= PLAUSIBLE.minPerCanCaffeineMg && per100 <= PLAUSIBLE.maxCaffeinePerCanMg) {
    return { value: Math.round(((per100 * 100) / sizeMl) * 10) / 10, action: 'caffeine_fixed' };
  }
  return { value: null, action: 'caffeine_nulled' };
}

/** Sugar per 100 ml: kept, recovered from a per-can value entered as per 100 ml, or nulled. */
export function fixSugar(per100: number | null, sizeMl: number | null): Fixed {
  if (per100 === null || per100 <= PLAUSIBLE.maxSugarPer100) return { value: per100, action: null };
  if (sizeMl !== null) {
    const asPerCan = (per100 * 100) / sizeMl;
    if (asPerCan <= PLAUSIBLE.maxSugarPer100) return { value: Math.round(asPerCan * 10) / 10, action: 'sugar_fixed' };
  }
  return { value: null, action: 'sugar_nulled' };
}

// ---------------------------------------------------------------- US set (D-05)

/** GS1 prefixes 000-139 (UPC) belong to the US and Canada, and 754-755 to Canada. */
export function hasUsPrefix(gtin: string): boolean {
  const prefix = Number(gtin.slice(1, 4));
  return prefix <= 139 || prefix === 754 || prefix === 755;
}

/**
 * A barcode issued outside the US and Canada that OFF also lists in other countries is that
 * country's product; its US tag is a stray scan (a traveler, an import shop). US-only imports stay.
 */
export function trustedCountries(gtin: string, countries: string[]): { countries: string[]; actions: CleanupAction[] } {
  if (!countries.includes('US') || countries.length < 2 || hasUsPrefix(gtin)) return { countries, actions: [] };
  return { countries: countries.filter((c) => c !== 'US'), actions: ['us_tag_dropped'] };
}
