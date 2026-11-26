/**
 * Invented demo catalog for local development and tests. No real brands (CLAUDE.md).
 * Barcodes use GS1 restricted-circulation prefixes (EAN-13 "20", UPC-A number system 2,
 * 0-prefixed EAN-8), so they can never match a real product.
 */
// Subpath import: tsx loads @app/shared as CommonJS, where the index's re-exports aren't visible.
import { computeCheckDigit, type Gtin14 } from '@app/shared/gtin';

const withCheck = (body: string): string => body + computeCheckDigit(body);
const gtin = (code: string): Gtin14 => code.padStart(14, '0') as Gtin14;

export const DEMO_UPDATED_AT = '2026-11-01T00:00:00.000Z';

export const demoBrands = [
  { id: '0b9a3c1e-0000-4000-8000-000000000001', name: 'Halden', slug: 'halden', country: 'US' },
  { id: '0b9a3c1e-0000-4000-8000-000000000002', name: 'Voltline', slug: 'voltline', country: 'US' },
  { id: '0b9a3c1e-0000-4000-8000-000000000003', name: 'Northpine', slug: 'northpine', country: 'US' },
] as const;

const [halden, voltline, northpine] = demoBrands;

export const demoDrinks = [
  { id: '1d000000-0000-4000-8000-000000000001', catalogNumber: 1, brandId: halden.id, line: 'Original', flavor: 'Glacier Citrus', sugarFree: false, limitedEdition: false, colors: ['#2E5E8C', '#F2EFE6', '#E8B04A'] },
  { id: '1d000000-0000-4000-8000-000000000002', catalogNumber: 2, brandId: halden.id, line: 'Original', flavor: 'Glacier Citrus Zero', sugarFree: true, limitedEdition: false, colors: ['#F2EFE6', '#2E5E8C', '#E8B04A'] },
  { id: '1d000000-0000-4000-8000-000000000003', catalogNumber: 3, brandId: halden.id, line: 'Reserve', flavor: 'Night Plum', sugarFree: false, limitedEdition: true, colors: ['#3B2140', '#C9A6C7', '#E8D9A8'] },
  { id: '1d000000-0000-4000-8000-000000000004', catalogNumber: 4, brandId: voltline.id, line: null, flavor: 'Static Mango', sugarFree: false, limitedEdition: false, colors: ['#E8792B', '#1F1F1F', '#F5D547'] },
  { id: '1d000000-0000-4000-8000-000000000005', catalogNumber: 5, brandId: voltline.id, line: null, flavor: 'Cold Front', sugarFree: true, limitedEdition: false, colors: ['#9CC9D9', '#1F1F1F', '#FFFFFF'] },
  { id: '1d000000-0000-4000-8000-000000000006', catalogNumber: 6, brandId: northpine.id, line: null, flavor: 'Cedar Lime', sugarFree: false, limitedEdition: false, colors: ['#3F5E3A', '#E9E4D4', '#B7C95A'] },
] as const;

const d = demoDrinks;

/** Scan-shaped codes for each demo variant, plus the stored GTIN-14. */
export const demoVariants = [
  // UPC-A (12 digits): scans as 12 digits on Android, 13 with a leading 0 on iOS.
  { code: withCheck('20000000001'), drinkId: d[0].id, sizeMl: 355, packCount: 1, caffeineMg: 160, sugarG: 38 },
  { code: withCheck('20000000002'), drinkId: d[0].id, sizeMl: 473, packCount: 1, caffeineMg: 200, sugarG: 51 },
  { code: withCheck('200000000030'), drinkId: d[0].id, sizeMl: 355, packCount: 4, caffeineMg: 160, sugarG: 38 },
  { code: withCheck('200000000041'), drinkId: d[1].id, sizeMl: 355, packCount: 1, caffeineMg: 160, sugarG: 0 },
  { code: withCheck('200000000052'), drinkId: d[2].id, sizeMl: 473, packCount: 1, caffeineMg: 200, sugarG: 44 },
  { code: withCheck('200000000063'), drinkId: d[3].id, sizeMl: 500, packCount: 1, caffeineMg: 150, sugarG: 55 },
  // An 8-digit code that is valid as both EAN-8 and UPC-E; stored under its EAN-8 reading.
  { code: '04200055', drinkId: d[4].id, sizeMl: 250, packCount: 1, caffeineMg: 80, sugarG: 0 },
  { code: withCheck('200000000074'), drinkId: d[5].id, sizeMl: 355, packCount: 1, caffeineMg: null, sugarG: 12 },
].map((v) => ({ ...v, gtin: gtin(v.code) }));

export const demoRegions = demoDrinks.map((drink) => ({ drinkId: drink.id, region: 'US' }));

const q = (value: string | number | boolean | null): string => {
  if (value === null) return 'NULL';
  if (typeof value === 'boolean') return value ? '1' : '0';
  if (typeof value === 'number') return String(value);
  return `'${value.replace(/'/g, "''")}'`;
};

const row = (values: (string | number | boolean | null)[]) => `(${values.map(q).join(', ')})`;

/** SQL statements that load the demo catalog. */
export function demoCatalogSql(): string[] {
  return [
    `INSERT INTO brands (id, name, slug, country, updated_at) VALUES ${demoBrands
      .map((b) => row([b.id, b.name, b.slug, b.country, DEMO_UPDATED_AT]))
      .join(', ')};`,
    `INSERT INTO drinks (id, catalog_number, brand_id, line, flavor, sugar_free, limited_edition, status, color_primary, color_secondary, color_accent, source, updated_at) VALUES ${demoDrinks
      .map((x) =>
        row([x.id, x.catalogNumber, x.brandId, x.line, x.flavor, x.sugarFree, x.limitedEdition, 'active', ...x.colors, 'manual', DEMO_UPDATED_AT]),
      )
      .join(', ')};`,
    `INSERT INTO drink_regions (drink_id, region) VALUES ${demoRegions.map((r) => row([r.drinkId, r.region])).join(', ')};`,
    `INSERT INTO variants (gtin, drink_id, size_ml, pack_count, country, caffeine_mg, sugar_g, updated_at) VALUES ${demoVariants
      .map((v) => row([v.gtin, v.drinkId, v.sizeMl, v.packCount, 'US', v.caffeineMg, v.sugarG, DEMO_UPDATED_AT]))
      .join(', ')};`,
  ];
}
