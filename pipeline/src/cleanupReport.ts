/**
 * What the #40 cleanup did to the US set: counts per action, drinks that left the US set, and
 * the barcodes worth a quick owner or admin look. Written to data/out/cleanup-us.json.
 */
import type { DrinkGroup } from './group';
import type { CleanupAction } from './normalize/cleanup';

/** Actions that leave something for a person to check: a name we couldn't fix, a value we had to drop. */
const NEEDS_A_LOOK: ReadonlySet<CleanupAction> = new Set(['generic_name', 'caffeine_nulled', 'sugar_nulled']);

export interface CleanupItem {
  gtin: string;
  drink: string;
  productName: string;
  actions: CleanupAction[];
}

export interface CleanupReport {
  /** Barcodes per action. */
  barcodes: Partial<Record<CleanupAction, number>>;
  /** Drinks no longer in the US set because every barcode's US tag was dropped (their numbers are retired). */
  removed: CleanupItem[];
  /** Barcodes of drinks still in the US set that need a person to look (the barcode itself may have lost its US tag). */
  flagged: CleanupItem[];
  /** Barcodes changed automatically (names re-derived, per-can values recovered). */
  fixed: CleanupItem[];
}

const label = (g: DrinkGroup) => `${g.brand.name} ${g.flavor}${g.sugarFree ? ' (sugar-free)' : ''}`;

/** `all`: every drink from the US query; `us`: the ones still in the US set after cleanup. */
export function cleanupReport(all: DrinkGroup[], us: DrinkGroup[]): CleanupReport {
  const inUs = new Set(us.map((g) => g.key));
  const barcodes: Partial<Record<CleanupAction, number>> = {};
  const removed: CleanupItem[] = [];
  const flagged: CleanupItem[] = [];
  const fixed: CleanupItem[] = [];
  for (const g of all) {
    for (const r of g.records) {
      for (const a of r.cleanup) barcodes[a] = (barcodes[a] ?? 0) + 1;
      if (r.cleanup.length === 0) continue;
      const item = { gtin: r.gtin, drink: label(g), productName: r.productName, actions: r.cleanup };
      if (!inUs.has(g.key)) removed.push(item);
      else if (r.cleanup.some((a) => NEEDS_A_LOOK.has(a))) flagged.push(item);
      else fixed.push(item);
    }
  }
  return { barcodes, removed, flagged, fixed };
}
