/**
 * Pipeline-local catalog shapes. They mirror `@app/shared` Brand/Drink/Variant but
 * use stable string keys instead of UUIDs and catalog numbers, which are assigned
 * when the catalog is loaded into D1.
 */
import type { Gtin14 } from '@app/shared/gtin';
import type { DrinkImage, DrinkStatus, RegionCode } from '@app/shared/types';

export type { BrandRef, ProductRecord } from '@app/shared/catalog/types';
/** An Open Food Facts image with the provenance D-07 requires (moved to @app/shared, #14). */
export type { CatalogImage as PipelineImage } from '@app/shared/catalog/types';
import type { BrandRef, CatalogImage as PipelineImage, ProductRecord } from '@app/shared/catalog/types';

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
