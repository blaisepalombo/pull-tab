import type { Drink } from '@app/shared/types';
import type { CatalogView } from '../data/catalog/CatalogStore';

const MAX_RESULTS = 50;

/**
 * Manual-log search (D-26). Digits are read as a barcode and normalized through the
 * catalog lookup (D-03); anything else matches every word against brand + flavor + line.
 */
export function searchCatalog(catalog: CatalogView, region: string, query: string): Drink[] {
  const q = query.trim();
  if (!q) return [];
  // People type barcodes the way they're printed: "0 12345 67890 5".
  const digits = /^[\d\s-]+$/.test(q) ? q.replace(/[\s-]/g, '') : null;
  if (digits && /^\d{6,14}$/.test(digits)) {
    const hit = catalog.findByBarcode(digits);
    return hit && hit.drink.regions.includes(region) ? [hit.drink] : [];
  }
  const words = q.toLowerCase().split(/\s+/);
  return catalog
    .drinksInRegion(region)
    .filter((d) => {
      const haystack = `${catalog.brand(d.brandId)?.name ?? ''} ${d.flavor} ${d.line ?? ''}`.toLowerCase();
      return words.every((w) => haystack.includes(w));
    })
    .slice(0, MAX_RESULTS);
}
