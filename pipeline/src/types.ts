/**
 * Pipeline-local catalog shapes. They mirror `@app/shared` Brand/Drink/Variant but
 * use stable string keys instead of UUIDs and catalog numbers, which are assigned
 * when the catalog is loaded into D1.
 */
import type { Gtin14 } from '@app/shared/gtin';
import type { DrinkImage, Rarity, RegionCode } from '@app/shared/types';

/** An Open Food Facts image with the provenance D-07 requires. Quality is scored later (D-10). */
export interface PipelineImage extends Omit<DrinkImage, 'quality' | 'source'> {
  source: 'openfoodfacts';
  quality: null;
  width: number;
  height: number;
}

export interface BrandRef {
  key: string;
  name: string;
}

/** One OFF product after normalization, before grouping. */
export interface ProductRecord {
  offCode: string;
  gtin: Gtin14;
  brand: BrandRef | null;
  productName: string;
  flavor: string;
  flavorKey: string;
  sugarFree: boolean;
  /** The name says sugar-free but nutrition says otherwise, or the reverse. */
  sugarFreeConflict: boolean;
  /** Some signal (name, labels or sugar data) said whether it is sugar-free. Unknowns follow their flavor siblings. */
  sugarFreeKnown: boolean;
  sizeMl: number | null;
  packCount: number;
  countries: RegionCode[];
  /** Countries OFF lists, including ones with no ISO mapping. */
  countryCount: number;
  caffeineMgPer100Ml: number | null;
  sugarGPer100Ml: number | null;
  /** The product had a caffeine value outside the plausible range; it was dropped. */
  caffeineImplausible: boolean;
  image: PipelineImage | null;
  uniqueScans: number;
  limitedSignal: boolean;
  obsolete: boolean;
}

export interface CatalogBrand {
  key: string;
  name: string;
  drinkCount: number;
}

export interface RarityResult {
  tier: Rarity;
  reasons: string[];
  /** Close to a tier boundary, so the second pass (D-09) must look at it. */
  nearBoundary: boolean;
  verified: false;
}

export interface CatalogDrink {
  key: string;
  brandKey: string;
  line: string | null;
  flavor: string;
  sugarFree: boolean;
  regions: RegionCode[];
  rarity: RarityResult;
  image: PipelineImage | null;
  source: 'openfoodfacts';
}

export interface CatalogVariant {
  gtin: Gtin14;
  drinkKey: string;
  offCode: string;
  sizeMl: number | null;
  packCount: number;
  countries: RegionCode[];
  caffeineMg: number | null;
  sugarG: number | null;
  caffeineMgPer100Ml: number | null;
  sugarGPer100Ml: number | null;
}

export interface Catalog {
  brands: CatalogBrand[];
  drinks: CatalogDrink[];
  variants: CatalogVariant[];
}
