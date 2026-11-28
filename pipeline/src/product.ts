/** One raw OFF product → a normalized `ProductRecord`, or the reason it was set aside. */
import { normalizeProduct, type ProductResult } from '@app/shared/catalog/product';
import { OffProduct } from './off/schema';

export type { ProductResult, RejectReason } from '@app/shared/catalog/product';

/** Validates OFF's loose JSON, then normalizes it with the rules the API's live lookup shares (#14). */
export function toProductRecord(raw: unknown): ProductResult {
  const parsed = OffProduct.safeParse(raw);
  if (!parsed.success) {
    const code = typeof raw === 'object' && raw !== null && 'code' in raw ? String(raw.code) : '';
    return { kind: 'rejected', offCode: code, reason: 'unparseable', countries: [] };
  }
  return normalizeProduct(parsed.data);
}
