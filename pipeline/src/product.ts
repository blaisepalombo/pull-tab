/** One raw OFF product → a normalized `ProductRecord`, or the reason it was set aside. */
import type { Gtin14, GtinError } from '@app/shared/gtin';
import { selectFrontImage } from './images';
import { canonicalBrand } from './normalize/brand';
import { countryCount, toRegionCodes } from './normalize/countries';
import { deriveFlavor, detectSugarFree, flavorKey, isLimitedEdition } from './normalize/flavor';
import { chooseName, fixCaffeine, fixSugar, hasForeignGenericWords, trustedCountries, type CleanupAction } from './normalize/cleanup';
import { normalizeCode } from './normalize/gtin';
import { isNotEnergyDrink } from './normalize/kind';
import { readNutrition } from './normalize/nutrition';
import { parsePack } from './normalize/pack';
import { OffProduct } from './off/schema';
import type { ProductRecord } from './types';

export type RejectReason = GtinError | 'unparseable' | 'no_brand' | 'no_name' | 'not_energy_drink';

export type ProductResult =
  | { kind: 'ok'; record: ProductRecord }
  | { kind: 'ambiguous'; offCode: string; candidates: Gtin14[]; name: string; countries: string[] }
  | { kind: 'rejected'; offCode: string; reason: RejectReason; countries: string[] };

function isObsolete(value: OffProduct['obsolete']): boolean {
  return value === true || value === 1 || value === 'on' || value === '1';
}

export function toProductRecord(raw: unknown): ProductResult {
  const parsed = OffProduct.safeParse(raw);
  if (!parsed.success) {
    const code = typeof raw === 'object' && raw !== null && 'code' in raw ? String(raw.code) : '';
    return { kind: 'rejected', offCode: code, reason: 'unparseable', countries: [] };
  }
  const p = parsed.data;
  // Prefer a name field that isn't a foreign generic description (#40).
  const chosen = chooseName([p.product_name_en, p.product_name]);
  const name = chosen.name;
  const countries = toRegionCodes(p.countries_tags);

  const code = normalizeCode(p.code);
  if (code.kind === 'rejected') return { kind: 'rejected', offCode: p.code, reason: code.reason, countries };
  if (code.kind === 'ambiguous') return { kind: 'ambiguous', offCode: p.code, candidates: code.candidates, name, countries };

  const brand = canonicalBrand(p.brands, p.brands_tags);
  if (brand === null) return { kind: 'rejected', offCode: p.code, reason: 'no_brand', countries };
  if (name.length === 0) return { kind: 'rejected', offCode: p.code, reason: 'no_name', countries };

  const nutrition = readNutrition(p.nutriments);
  if (isNotEnergyDrink(p.categories_tags, brand.key, nutrition.caffeineMgPer100Ml, name)) {
    return { kind: 'rejected', offCode: p.code, reason: 'not_energy_drink', countries };
  }
  const sugar = detectSugarFree(name, p.labels_tags, p.categories_tags, nutrition.sugarGPer100Ml);
  const rawBrand = p.brands?.split(',')[0] ?? '';
  const flavor = deriveFlavor(name, [brand.name, brand.key, rawBrand, ...(p.brands?.split(',') ?? [])]);
  const pack = parsePack(p.quantity, name, p.product_quantity, p.product_quantity_unit);
  const caffeine = fixCaffeine(nutrition.caffeineMgPer100Ml, pack.sizeMl);
  const sugarPer100 = fixSugar(nutrition.sugarGPer100Ml, pack.sizeMl);
  const trusted = trustedCountries(code.gtin, countries);
  const genericName = hasForeignGenericWords(name) && flavor === 'Original';
  const cleanup: CleanupAction[] = [
    ...chosen.actions,
    ...(genericName ? (['generic_name'] as const) : []),
    ...[caffeine.action, sugarPer100.action].filter((a): a is CleanupAction => a !== null),
    ...trusted.actions,
  ];

  return {
    kind: 'ok',
    record: {
      offCode: p.code,
      gtin: code.gtin,
      brand,
      productName: name,
      flavor,
      flavorKey: flavorKey(flavor),
      sugarFree: sugar.sugarFree,
      sugarFreeConflict: sugar.conflict,
      sugarFreeKnown: sugar.known,
      sizeMl: pack.sizeMl,
      packCount: pack.packCount,
      countries: trusted.countries,
      countryCount: countryCount(p.countries_tags),
      caffeineMgPer100Ml: caffeine.value,
      sugarGPer100Ml: sugarPer100.value,
      caffeineImplausible: nutrition.caffeineImplausible,
      image: selectFrontImage(p),
      uniqueScans: Number.isFinite(p.unique_scans_n) ? (p.unique_scans_n ?? 0) : 0,
      limitedEdition: isLimitedEdition(name, p.labels_tags),
      obsolete: isObsolete(p.obsolete),
      cleanup,
    },
  };
}
