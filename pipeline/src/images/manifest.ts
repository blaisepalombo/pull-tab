/**
 * The image manifest (`pipeline/data/out/images-us.json`): one entry per US drink with a
 * credited Open Food Facts front photo. Processed images are derivatives of CC BY-SA photos
 * and keep that license and the original credit (D-07).
 */
import type { GateMetrics, RejectReason } from './gate';

export type ImageStatus = 'passed' | 'rejected' | 'error';

export interface ImageEntry {
  drinkKey: string;
  /** From catalog-numbers.json; null if the drink hasn't been numbered yet. */
  drinkId: string | null;
  source: 'openfoodfacts';
  /** OFF uploader, credited on the drink page. */
  author: string;
  license: string;
  /** OFF product page. */
  sourceUrl: string;
  /** The photo this was made from. */
  originalUrl: string;
  status: ImageStatus;
  reasons: RejectReason[];
  /** Set when status is 'error' (download or decode failed). */
  error: string | null;
  /** 0-1 from the gate; 0 when rejected before scoring. */
  quality: number;
  /** The gate's measurements, so a verdict can be checked; null when the photo couldn't be read. */
  metrics: GateMetrics | null;
  /** Processed WebP, relative to the images folder; null unless passed. */
  file: string | null;
  sha256: string | null;
  /** Object key in the R2 bucket once uploaded; null unless passed and the drink has an id. */
  r2Key: string | null;
  /** What was done to the original, for the derivative notice. */
  modifications: string;
}

export interface ImageManifest {
  generatedAt: string;
  region: string;
  template: { width: number; height: number; canHeight: number };
  model: string;
  entries: Record<string, ImageEntry>;
}

export const MODIFICATIONS = 'Background removed, cropped, scaled and centered on a transparent canvas';

/**
 * Object key: the drink id plus the start of the image's SHA-256, so a replaced image gets a new
 * URL and can't be served stale from the CDN.
 */
export function r2KeyFor(drinkId: string | null, sha256: string): string | null {
  return drinkId === null ? null : `drinks/${drinkId}-${sha256.slice(0, 12)}.webp`;
}

export function summarize(manifest: ImageManifest): { total: number; passed: number; rejected: number; errors: number; byReason: Record<string, number> } {
  const entries = Object.values(manifest.entries);
  const byReason: Record<string, number> = {};
  for (const e of entries) for (const r of e.reasons) byReason[r] = (byReason[r] ?? 0) + 1;
  return {
    total: entries.length,
    passed: entries.filter((e) => e.status === 'passed').length,
    rejected: entries.filter((e) => e.status === 'rejected').length,
    errors: entries.filter((e) => e.status === 'error').length,
    byReason,
  };
}
