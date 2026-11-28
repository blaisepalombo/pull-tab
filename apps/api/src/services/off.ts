/**
 * Open Food Facts product API, one barcode at a time (#14). The product endpoint isn't
 * throttled like search, but every call is short and its misses are cached (`off_misses`).
 * Only the barcode leaves the Worker: no user id, token or location (privacy policy, #36).
 */
import type { OffProductData } from '@app/shared/catalog';
import { z } from 'zod';
import type { OffProductFetch } from '../context';

const OFF_PRODUCT_URL = 'https://world.openfoodfacts.org/api/v2/product';
/** A plain client name, never a contact address (OFF asks automated clients to name themselves). */
export const OFF_USER_AGENT = 'PullTab/0.1';
const OFF_TIMEOUT_MS = 4000;

/** The fields normalization reads (`@app/shared/catalog`). */
const FIELDS = [
  'code',
  'product_name',
  'product_name_en',
  'brands',
  'brands_tags',
  'categories_tags',
  'labels_tags',
  'countries_tags',
  'quantity',
  'product_quantity',
  'product_quantity_unit',
  'serving_size',
  'nutriments',
  'images',
  'lang',
  'unique_scans_n',
  'obsolete',
].join(',');

/** OFF's GTIN forms to try: 13 digits first (how it stores UPC-A as EAN-13), then 12 for a UPC-A. */
export function offCodes(gtin: string): string[] {
  const thirteen = gtin.slice(1);
  if (/^0{6}\d{8}$/.test(gtin)) return [gtin.slice(6)];
  return thirteen.startsWith('0') ? [thirteen, thirteen.slice(1)] : [thirteen];
}

/** The production fetch: OFF's product API, with a short timeout. */
export const liveOffProduct: OffProductFetch = async (gtin) => {
  for (const code of offCodes(gtin)) {
    const response = await fetch(`${OFF_PRODUCT_URL}/${code}.json?fields=${FIELDS}`, {
      headers: { 'User-Agent': OFF_USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(OFF_TIMEOUT_MS),
    });
    if (response.status === 404) continue;
    if (!response.ok) throw new Error(`Open Food Facts answered ${response.status}`);
    const body = (await response.json()) as { status?: number; product?: unknown };
    if (body.status === 1 && body.product) return body.product;
  }
  return null;
};

const num = z.union([z.number(), z.string()]).transform((v) => (typeof v === 'number' ? v : Number(v)));
const OffImage = z
  .object({
    uploader: z.string().optional(),
    uploaded_t: num.optional(),
    imgid: z.union([z.string(), z.number()]).transform(String).optional(),
    rev: z.union([z.string(), z.number()]).transform(String).optional(),
    sizes: z.record(z.string(), z.object({ w: z.number().optional(), h: z.number().optional() })).optional(),
  })
  .loose();

/** OFF data is user-entered and loosely typed: every field is optional and parsing is lenient. */
const OffProduct = z
  .object({
    code: z.string(),
    product_name: z.string().optional(),
    product_name_en: z.string().optional(),
    brands: z.string().optional(),
    brands_tags: z.array(z.string()).optional(),
    categories_tags: z.array(z.string()).optional(),
    labels_tags: z.array(z.string()).optional(),
    countries_tags: z.array(z.string()).optional(),
    quantity: z.string().optional(),
    product_quantity: num.optional(),
    product_quantity_unit: z.string().optional(),
    serving_size: z.string().optional(),
    nutriments: z.record(z.string(), z.unknown()).optional(),
    images: z.record(z.string(), OffImage).optional(),
    lang: z.string().optional(),
    unique_scans_n: num.optional(),
    obsolete: z.union([z.string(), z.boolean(), z.number()]).optional(),
  })
  .loose();

/** OFF's JSON → the shape the shared normalizers read, or null when it isn't a product at all. */
export function parseOffProduct(raw: unknown): OffProductData | null {
  const parsed = OffProduct.safeParse(raw);
  return parsed.success ? (parsed.data as OffProductData) : null;
}
