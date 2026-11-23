/** Import-boundary barcode handling (D-03): every OFF code goes through `normalizeGtin`. */
import { gtinCandidates, normalizeGtin, type Gtin14, type GtinError } from '@app/shared/gtin';

export type CodeResult =
  | { kind: 'ok'; gtin: Gtin14 }
  | { kind: 'ambiguous'; candidates: Gtin14[] }
  | { kind: 'rejected'; reason: GtinError };

/**
 * OFF has no scanner format, so an 8-digit code valid as both EAN-8 and UPC-E is
 * ambiguous. Those are kept aside with both readings rather than guessed.
 */
export function normalizeCode(code: string): CodeResult {
  const result = normalizeGtin(code);
  if (result.ok) return { kind: 'ok', gtin: result.gtin };
  if (result.reason === 'ambiguous_8_digit') return { kind: 'ambiguous', candidates: gtinCandidates(code) };
  return { kind: 'rejected', reason: result.reason };
}
