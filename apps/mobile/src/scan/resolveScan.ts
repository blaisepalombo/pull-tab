import { gtinCandidates, type BarcodeFormat, type Gtin14 } from '@app/shared/gtin';
import type { BarcodeLookupResponse, BarcodeMatch } from '@app/shared';
import { NetworkFailure } from '../data/api/ApiClient';
import type { CatalogView } from '../data/catalog/CatalogStore';

export type ScanResult =
  /** In the catalog. `gtin` is the scanned variant (a multipack maps to its drink, D-02). */
  | { kind: 'found'; drinkId: string; gtin: Gtin14 }
  /** A valid barcode that isn't in the catalog. */
  | { kind: 'unknown'; gtin: Gtin14 }
  /** Not a retail barcode we can read (bad check digit, wrong length). */
  | { kind: 'invalid' }
  /** An 8-digit code whose two readings are two different drinks. */
  | { kind: 'ambiguous' }
  /** Not on the phone, and the server couldn't be reached. */
  | { kind: 'offline'; gtin: Gtin14 }
  /** Not on the phone, and the server answered with an error. */
  | { kind: 'serverDown'; gtin: Gtin14 };

export interface ScanDeps {
  catalog: () => CatalogView;
  /** GET /barcodes/:code. Absent in the offline demo build. */
  lookup?: (code: string, format: BarcodeFormat | undefined) => Promise<BarcodeLookupResponse>;
  /** Puts a drink the server found on the phone right away, so it can be logged now. */
  remember?: (match: BarcodeMatch) => void;
  /** Pulls the rest of the catalog's changes; runs in the background, never awaited. */
  syncCatalog?: () => Promise<void>;
}

/**
 * Turns a scanned barcode into a drink: the phone's catalog first (D-11), then the API. Raw
 * scanner output is only ever compared after `gtinCandidates` (D-03); an ambiguous 8-digit code
 * without a format is tried both ways.
 */
export async function resolveScan(deps: ScanDeps, raw: string, format: BarcodeFormat | undefined): Promise<ScanResult> {
  const candidates = gtinCandidates(raw, format);
  const first = candidates[0];
  if (!first) return { kind: 'invalid' };

  const local = deps.catalog().findByBarcode(raw, format);
  if (local) return { kind: 'found', drinkId: local.drink.id, gtin: local.variant.gtin };
  if (!deps.lookup) return { kind: 'unknown', gtin: first };

  let response: BarcodeLookupResponse;
  try {
    response = await deps.lookup(raw, format);
  } catch (e) {
    if (e instanceof NetworkFailure) return { kind: e.serverError ? 'serverDown' : 'offline', gtin: first };
    throw e;
  }
  const drinks = new Set(response.matches.map((m) => m.drink.id));
  if (drinks.size > 1) return { kind: 'ambiguous' };
  // Prefer the reading the scanner's format implies (candidates are in that order).
  const match = [...response.matches].sort((a, b) => candidates.indexOf(a.variant.gtin) - candidates.indexOf(b.variant.gtin))[0];
  if (!match) return { kind: 'unknown', gtin: first };
  deps.remember?.(match);
  void deps.syncCatalog?.().catch(() => undefined);
  return { kind: 'found', drinkId: match.drink.id, gtin: match.variant.gtin };
}
