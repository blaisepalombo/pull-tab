/**
 * Request and response shapes for API endpoints that `types.ts` doesn't cover yet
 * (added with the API skeleton, milestone 1).
 */
import type { BarcodeFormat, Gtin14 } from './gtin';
import type { Brand, Drink, RegionCode, Variant } from './types';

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
  | 'unknown_barcode'
  | 'ambiguous_barcode'
  | 'client_log_id_conflict'
  | 'resync_required'
  | 'payload_too_large'
  | 'rate_limited'
  | 'internal';
