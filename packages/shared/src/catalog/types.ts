/**
 * Shapes for turning one Open Food Facts product into catalog data, shared by the pipeline
 * (bulk import) and the API (live lookup of one barcode, #14). The callers validate OFF's JSON
 * with their own zod version and hand these plain shapes in.
 */
import type { Gtin14 } from '../gtin';
import type { DrinkColors, DrinkImage, RegionCode } from '../types';
import type { CleanupAction } from './normalize/cleanup';

/** Can colors for the illustrated can (D-10, D-34). */
export type CanColors = DrinkColors;

/** An uploaded (`images["1"]`) or selected (`images["front_en"]`) OFF image. */
export interface OffImageData {
  uploader?: string | undefined;
  uploaded_t?: number | undefined;
  imgid?: string | undefined;
  rev?: string | undefined;
  sizes?: Record<string, { w?: number | undefined; h?: number | undefined }> | undefined;
}

/** The slice of an OFF product that normalization reads, already parsed. */
export interface OffProductData {
  code: string;
  product_name?: string | undefined;
  product_name_en?: string | undefined;
  brands?: string | undefined;
  brands_tags?: string[] | undefined;
  categories_tags?: string[] | undefined;
  labels_tags?: string[] | undefined;
  countries_tags?: string[] | undefined;
  quantity?: string | undefined;
  product_quantity?: number | undefined;
  product_quantity_unit?: string | undefined;
  serving_size?: string | undefined;
  nutriments?: Record<string, unknown> | undefined;
  images?: Record<string, OffImageData> | undefined;
  lang?: string | undefined;
  unique_scans_n?: number | undefined;
  last_modified_t?: number | undefined;
  obsolete?: string | boolean | number | undefined;
}

/** An Open Food Facts image with the provenance D-07 requires. Quality is scored later (D-10). */
export interface CatalogImage extends Omit<DrinkImage, 'quality' | 'source'> {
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
  image: CatalogImage | null;
  uniqueScans: number;
  /** The name or OFF labels say "limited edition" / "limited release" outright (D-33). */
  limitedEdition: boolean;
  obsolete: boolean;
  /** What the #40 cleanup changed or flagged on this barcode. */
  cleanup: CleanupAction[];
}
