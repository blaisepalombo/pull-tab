/**
 * Request and response shapes for API endpoints that `types.ts` doesn't cover yet
 * (added with the API skeleton, milestone 1).
 */
import type { BarcodeFormat, Gtin14 } from './gtin';
import type { Brand, Drink, Id, IsoDateTime, LogResult, RegionCode, Variant } from './types';

/** GET /drinks/:id */
export interface DrinkDetailResponse {
  drink: Drink;
  brand: Brand;
  variants: Variant[];
}

export interface BarcodeMatch {
  variant: Variant;
  drink: Drink;
}

/**
 * GET /barcodes/:code?format=. `candidates` are the GTIN-14 readings of the code (two for an
 * ambiguous 8-digit code). An empty `matches` means the barcode isn't in the catalog.
 */
export interface BarcodeLookupResponse {
  candidates: Gtin14[];
  matches: BarcodeMatch[];
}

/**
 * POST /suggestions/size (#11): one user's answer to "What size was it?" for a barcode with no
 * size. Stored as a pending correction; nothing becomes official until review (#14, #15).
 * One suggestion per user and barcode; sending again returns the first one unchanged.
 */
export interface SizeSuggestionRequest {
  barcode: string;
  format?: BarcodeFormat;
  sizeMl: number;
}

export interface SizeSuggestionResponse {
  gtin: Gtin14;
  sizeMl: number;
  status: 'pending';
}

/**
 * POST /submissions/new-drink (#14, D-37): a barcode the catalog and Open Food Facts don't have.
 * It's logged right away as a pending drink in the user's collection, and a `newDrink`
 * submission goes to review. Send `brandId` for an existing brand, or `brandName` for a new one.
 * Retrying with the same `clientLogId` returns the first result.
 */
/** Longest brand and flavor a quick-add takes (#14). */
export const NEW_DRINK_BRAND_MAX = 60;
export const NEW_DRINK_FLAVOR_MAX = 80;
/** Plausible amounts per can for what a user reads off the can (#14). Blank is null (D-30). */
export const NEW_DRINK_CAFFEINE_MAX_MG = 500;
export const NEW_DRINK_SUGAR_MAX_G = 100;

export interface NewDrinkRequest {
  clientLogId: string;
  barcode: string;
  format?: BarcodeFormat;
  seenAt: IsoDateTime;
  brandId?: Id;
  brandName?: string;
  flavor: string;
  /** Null when the user tapped "Not sure" (D-30). */
  sizeMl: number | null;
  sugarFree: boolean;
  /** Per can, as printed. Null or absent when not given. Sugar above 0 can't be sugar-free. */
  caffeineMg?: number | null;
  sugarG?: number | null;
}

export interface NewDrinkResponse {
  drink: Drink;
  brand: Brand;
  variant: Variant;
  log: LogResult;
  /** True when someone had already added this barcode: this log joined their pending drink. */
  merged: boolean;
}

/** GET /me/pending-drinks: your pending drinks, with what the phone needs to show them. */
export interface PendingDrink {
  drink: Drink;
  brand: Brand;
  variants: Variant[];
}

/** PATCH /me. At least one field. */
export interface UpdateMeRequest {
  displayName?: string;
  region?: RegionCode;
  shareLogs?: boolean;
}

/** Regions the app supports today (D-05). */
export const SUPPORTED_REGIONS = ['US'] as const;

/** GET /collection sort fields (the whitelist). */
export const COLLECTION_SORTS = ['firstLoggedAt', 'updatedAt'] as const;
export type CollectionSort = (typeof COLLECTION_SORTS)[number];

/** `ApiError.error.code` values. */
export type ApiErrorCode =
  | 'validation_failed'
  | 'invalid_barcode'
  | 'unauthorized'
  | 'invalid_id_token'
  | 'invalid_refresh_token'
  | 'refresh_token_reused'
  | 'not_found'
  | 'not_in_collection'
  | 'log_not_found'
  | 'barcode_in_catalog'
  | 'unknown_barcode'
  | 'ambiguous_barcode'
  | 'client_log_id_conflict'
  | 'resync_required'
  | 'payload_too_large'
  | 'rate_limited'
  | 'internal';
