/**
 * Pipeline-local catalog shapes. They mirror `@app/shared` Brand/Drink/Variant but
 * use stable string keys instead of UUIDs and catalog numbers, which are assigned
 * when the catalog is loaded into D1.
 */
import type { Gtin14 } from '@app/shared/gtin';
import type { CleanupAction } from './normalize/cleanup';
import type { DrinkImage, DrinkStatus, RegionCode } from '@app/shared/types';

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
  /** The name or OFF labels say "limited edition" / "limited release" outright (D-33). */
  limitedEdition: boolean;
  obsolete: boolean;
  /** What the #40 cleanup changed or flagged on this barcode. */
  cleanup: CleanupAction[];
}

export interface CatalogBrand {
  key: string;
  name: string;
  drinkCount: number;
}

export interface CatalogDrink {
  key: string;
  brandKey: string;
  line: string | null;
  flavor: string;
  sugarFree: boolean;
  regions: RegionCode[];
  /** Factual tags only (D-33): discontinued when every barcode is obsolete in OFF. */
  status: DrinkStatus;
  limitedEdition: boolean;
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
