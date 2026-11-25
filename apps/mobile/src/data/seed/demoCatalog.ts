/**
 * Invented demo catalog for milestone 3. No real brands (CLAUDE.md): every brand,
 * flavor and color scheme here is made up. Barcodes use the GS1 restricted-circulation
 * prefix 2, so they can't collide with real products.
 */
import { computeCheckDigit, normalizeGtin, type Gtin14 } from '@app/shared/gtin';
import type { Brand, Drink, Rarity, RegionCode, Variant } from '@app/shared/types';

export const DEMO_CATALOG_VERSION = 'seed-v1';
const UPDATED = '2026-11-01T00:00:00.000Z';

function uuid(kind: 'b' | 'd', n: number): string {
  return `00000000-0000-4000-8${kind}00-${String(n).padStart(12, '0')}`;
}

/** The id of the demo drink with this catalog number. */
export function demoDrinkId(catalogNumber: number): string {
  return uuid('d', catalogNumber);
}

/** UPC-A with number system 2 (restricted circulation), returned as a normalized GTIN-14. */
function demoGtin(brandNo: number, item: number): Gtin14 {
  const body = `2${String(brandNo).padStart(5, '0')}${String(item).padStart(5, '0')}`;
  const result = normalizeGtin(`${body}${computeCheckDigit(body)}`, 'upc_a');
  if (!result.ok) throw new Error(`Bad demo barcode ${body}: ${result.reason}`);
  return result.gtin;
}

interface BrandRow {
  name: string;
  country: RegionCode;
}

const brandRows: BrandRow[] = [
  { name: 'Kestrel', country: 'US' },
  { name: 'Quell', country: 'US' },
  { name: 'Parallax', country: 'US' },
  { name: 'Vanta', country: 'US' },
  { name: 'Novaline', country: 'US' },
  { name: 'Halden', country: 'US' },
  { name: 'Okto', country: 'US' },
  { name: 'Tidewell', country: 'US' },
  { name: 'Morrow', country: 'GB' },
];

type Row = [
  no: number,
  brand: number,
  flavor: string,
  rarity: Rarity,
  body: string,
  band: string,
  caffeineMg: number | null,
  sugarG: number | null,
  sizesMl: number[],
  extra?: { sugarFree?: boolean; line?: string; regions?: RegionCode[]; multipack?: boolean },
];

const rows: Row[] = [
  [88, 0, 'Zero Ice', 'common', '#E8F1F5', '#1B4B6B', 160, 0, [355, 473], { sugarFree: true, multipack: true }],
  [91, 0, 'Original', 'common', '#1B4B6B', '#E8F1F5', 160, 38, [355, 473]],
  [104, 0, 'Citrus Lift', 'common', '#F4E04D', '#1B4B6B', 160, 36, [473]],
  [117, 0, 'Blue Raspberry Zero', 'uncommon', '#16357A', '#7FD3FF', 160, 0, [473], { sugarFree: true }],
  [156, 1, 'Black Cherry', 'common', '#1D0710', '#C4103D', 200, 41, [355, 473], { multipack: true }],
  [161, 1, 'Cherry Zero', 'common', '#F7E9EC', '#C4103D', 200, 0, [473], { sugarFree: true }],
  [173, 1, 'Wild Berry', 'uncommon', '#3B0A2E', '#E84FA8', 200, 39, [473]],
  [207, 2, 'Blood Orange', 'common', '#2B0D06', '#FF5A1F', 150, 32, [355, 473]],
  [212, 2, 'Tangerine Zero', 'common', '#FFF1E6', '#FF5A1F', 150, 0, [355], { sugarFree: true }],
  [226, 2, 'Guava Pulse', 'limited', '#FF7A8A', '#2B0D06', 150, 30, [473], { line: 'Summer Run' }],
  [298, 3, 'Sour Plum', 'uncommon', '#0B0B0F', '#9E5BFF', 300, 0, [473], { sugarFree: true }],
  [301, 3, 'Night Grape', 'common', '#0B0B0F', '#5B6CFF', 300, 0, [473], { sugarFree: true }],
  [315, 3, 'Cold Brew Cola', 'discontinued', '#2A1A12', '#D8B48A', 300, 12, [355]],
  [391, 4, 'Mango Static', 'regional', '#3A1D00', '#FFB000', 180, 44, [473], { regions: ['US'] }],
  [396, 4, 'Pineapple Drift', 'common', '#FFE36E', '#3A1D00', 180, 42, [473]],
  [402, 4, 'Peach Zero', 'common', '#FFD9C2', '#C2410C', 180, 0, [355, 473], { sugarFree: true }],
  [412, 5, 'Glacier Lime', 'uncommon', '#0F3D2E', '#C8F04A', 160, 0, [355, 473], { sugarFree: true }],
  [414, 5, 'Yuzu Frost', 'common', '#E9F7EF', '#0F3D2E', 160, 0, [355], { sugarFree: true }],
  [420, 5, 'Pear Mint', 'common', '#C8F04A', '#0F3D2E', 160, 28, [473]],
  [427, 5, 'Arctic Berry', 'regional', '#123B5C', '#B8E1FF', 160, 0, [473], { sugarFree: true }],
  [533, 6, 'Ultraviolet Grape', 'uncommon', '#120A2A', '#7B3CFF', 200, 0, [473], { sugarFree: true }],
  [538, 6, 'Lychee Bloom', 'common', '#FCE7F3', '#7B3CFF', 200, 31, [355, 473]],
  [541, 6, 'Dragonfruit Zero', 'common', '#120A2A', '#FF3DA8', 200, 0, [473], { sugarFree: true }],
  [547, 6, 'Midnight Watermelon Sour Lime Twist', 'limited', '#0A2A12', '#FF4D6D', 200, 0, [473], { sugarFree: true, line: 'Night Shift' }],
  [550, 6, 'Okto Classic', 'common', '#7B3CFF', '#120A2A', 200, 40, [473]],
  [601, 7, 'Sea Salt Melon', 'limited', '#0E2F3A', '#5FE0C8', 140, 0, [355], { sugarFree: true }],
  [608, 7, 'Coconut Lime', 'common', '#F2F5EC', '#2F7D32', 140, 22, [355]],
  [612, 7, 'Kiwi Current', 'uncommon', '#2F7D32', '#E6F59A', 140, 24, [355, 473]],
  [619, 7, 'Tidewell Original', 'common', '#0E2F3A', '#F2F5EC', 140, 35, [473]],
  [630, 7, 'Blackcurrant Zero', 'regional', '#1C1030', '#B07CFF', 140, 0, [355], { sugarFree: true }],
  [702, 8, 'Rhubarb Zest', 'regional', '#F5D0D8', '#7A1F3D', 80, 0, [250], { sugarFree: true, regions: ['GB'] }],
];

function build() {
  const brands: Brand[] = brandRows.map((b, i) => ({
    id: uuid('b', i + 1),
    name: b.name,
    slug: b.name.toLowerCase(),
    country: b.country,
    updatedAt: UPDATED,
  }));

  const drinks: Drink[] = [];
  const variants: Variant[] = [];
  for (const [no, brandIndex, flavor, rarity, body, band, caffeineMg, sugarG, sizes, extra = {}] of rows) {
    const brand = brands[brandIndex];
    if (!brand) throw new Error(`Unknown brand index ${brandIndex}`);
    const id = uuid('d', no);
    drinks.push({
      id,
      catalogNumber: no,
      brandId: brand.id,
      line: extra.line ?? null,
      flavor,
      sugarFree: extra.sugarFree ?? false,
      rarity,
      regions: extra.regions ?? ['US'],
      status: rarity === 'discontinued' ? 'discontinued' : 'active',
      colors: { primary: body, secondary: band, accent: band },
      image: null,
      firstLoggedBy: null,
      photoCredit: null,
      source: 'manual',
      updatedAt: UPDATED,
    });
    sizes.forEach((sizeMl, i) => {
      variants.push({
        gtin: demoGtin(brandIndex + 1, no * 10 + i),
        drinkId: id,
        sizeMl,
        packCount: 1,
        country: brand.country,
        caffeineMg,
        sugarG,
        updatedAt: UPDATED,
      });
    });
    if (extra.multipack) {
      variants.push({
        gtin: demoGtin(brandIndex + 1, no * 10 + 9),
        drinkId: id,
        sizeMl: sizes[0] ?? 355,
        packCount: 4,
        country: brand.country,
        caffeineMg,
        sugarG,
        updatedAt: UPDATED,
      });
    }
  }
  return { brands, drinks, variants };
}

export const demoCatalog = build();
