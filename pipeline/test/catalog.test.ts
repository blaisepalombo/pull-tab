import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { groupsInRegion, normalizeAll, toCatalog } from '../src/build';
import { findCaffeineSpread, findNearDuplicates, groupDrinks, mergeDuplicates, resolveUnknownSugar, type DrinkGroup } from '../src/group';
import { imageFolder, selectFrontImage } from '../src/images';
import { OffProduct } from '../src/off/schema';
import { computeStats } from '../src/stats';
import type { ProductRecord } from '../src/types';

const fixture = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'off-sample.json'), 'utf8')) as { products: unknown[] };
const normalized = normalizeAll(fixture.products);
const drink = (key: string) => normalized.groups.find((g) => g.key === key);

describe('normalizeAll on the fixture', () => {
  it('sets aside ambiguous, bad and unbranded codes with reasons', () => {
    expect(normalized.ambiguous.map((a) => a.offCode)).toEqual(['01234565']);
    expect(normalized.rejected.map((r) => [r.offCode, r.reason]).sort()).toEqual([
      ['0081234000066', 'no_brand'],
      ['0081234000067', 'bad_check_digit'],
    ]);
  });

  it('merges the 12- and 13-digit entries for one GTIN', () => {
    expect(normalized.merged.get('00081234000011')).toEqual(['0081234000011', '081234000011']);
    const merged = normalized.records.find((r) => r.gtin === '00081234000011')!;
    expect(merged.uniqueScans).toBe(43);
    expect(merged.countries).toEqual(['CA', 'US']);
    expect(merged.image).not.toBeNull();
  });

  it('groups sizes and multipacks of one flavor into one drink', () => {
    const citrus = drink('halden|citrus-rush|reg')!;
    expect(citrus.records.map((r) => r.gtin).sort()).toEqual(['00081234000011', '00081234000028', '00081234000042']);
    expect(citrus.flavor).toBe('Citrus Rush');
    expect(citrus.brand).toEqual({ key: 'halden', name: 'Halden' });
    expect(citrus.records.find((r) => r.gtin === '00081234000042')).toMatchObject({ packCount: 4, sizeMl: 473 });
  });

  it('makes the sugar-free version its own drink', () => {
    expect(drink('halden|citrus-rush|sf')?.records).toHaveLength(1);
  });

  it('scopes drinks to a region', () => {
    const us = groupsInRegion(normalized.groups, 'US').map((g) => g.key);
    expect(us).toEqual(['brightwake|frost-limited|sf', 'halden|citrus-rush|reg', 'halden|citrus-rush|sf']);
    expect(normalized.groups).toHaveLength(5);
  });
});

describe('toCatalog', () => {
  const catalog = toCatalog(normalized.groups);

  it('outputs brands, drinks and variants with per-can nutrition', () => {
    expect(catalog.brands.map((b) => [b.key, b.drinkCount])).toEqual([
      ['brightwake', 1],
      ['halden', 2],
      ['voltfern', 2],
    ]);
    const v = catalog.variants.find((x) => x.gtin === '00081234000011')!;
    expect(v).toMatchObject({ drinkKey: 'halden|citrus-rush|reg', sizeMl: 473, caffeineMg: 151, sugarG: 52 });
  });

  it('carries D-07 image provenance on drinks', () => {
    const d = catalog.drinks.find((x) => x.key === 'halden|citrus-rush|reg')!;
    expect(d.image).toEqual({
      url: 'https://images.openfoodfacts.org/images/products/008/123/400/0011/front_en.4.full.jpg',
      source: 'openfoodfacts',
      author: 'fixture-photographer',
      license: 'CC-BY-SA-3.0',
      sourceUrl: 'https://world.openfoodfacts.org/product/0081234000011',
      quality: null,
      width: 900,
      height: 1200,
    });
  });

  it('tags only facts from the data (D-33)', () => {
    const byKey = Object.fromEntries(catalog.drinks.map((d) => [d.key, d]));
    expect(byKey['voltfern|old-recipe|reg']).toMatchObject({ status: 'discontinued', limitedEdition: false });
    expect(byKey['brightwake|frost-limited|sf']).toMatchObject({ status: 'active', limitedEdition: true });
    expect(catalog.drinks.filter((d) => d.limitedEdition).map((d) => d.key)).toEqual(['brightwake|frost-limited|sf']);
  });
});

describe('computeStats', () => {
  it('counts the US scope', () => {
    const us = groupsInRegion(normalized.groups, 'US');
    const s = computeStats('US', 'US', normalized, us, toCatalog(us));
    expect(s).toMatchObject({ drinks: 3, brands: 2, barcodes: 5, ambiguous: 1, multipackBarcodes: 1, sugarFreeDrinks: 2 });
    expect(s.rejected).toEqual({ no_brand: 1, bad_check_digit: 1 });
    expect(s.pct.drinksWithUsableImage).toBe(33.3);
  });
});

function record(overrides: Partial<ProductRecord>): ProductRecord {
  return {
    offCode: '0081234000011',
    gtin: '00081234000011' as ProductRecord['gtin'],
    brand: { key: 'halden', name: 'Halden' },
    productName: 'Citrus Rush',
    flavor: 'Citrus Rush',
    flavorKey: 'citrus-rush',
    sugarFree: false,
    sugarFreeConflict: false,
    sugarFreeKnown: true,
    sizeMl: 473,
    packCount: 1,
    countries: ['US'],
    countryCount: 1,
    caffeineMgPer100Ml: 32,
    sugarGPer100Ml: 11,
    caffeineImplausible: false,
    image: null,
    uniqueScans: 1,
    limitedEdition: false,
    obsolete: false,
    cleanup: [],
    ...overrides,
  };
}

function group(key: string, flavor: string, records: ProductRecord[]): DrinkGroup {
  return { key, brand: { key: 'halden', name: 'Halden' }, flavor, sugarFree: false, records, regions: ['US'], image: null };
}

describe('grouping problem detectors', () => {
  it('flags flavors one or two letters apart within a brand', () => {
    const a = group('a', 'Citrus Rush', [record({ flavorKey: 'citrus-rush' })]);
    const b = group('b', 'Citrus Rsh', [record({ flavorKey: 'citrus-rsh' })]);
    const c = group('c', 'Mango', [record({ flavorKey: 'mango' })]);
    expect(findNearDuplicates([a, b, c])).toEqual([{ brandKey: 'halden', a: 'Citrus Rush', b: 'Citrus Rsh' }]);
  });

  it('flags a drink whose barcodes disagree on caffeine by more than 2x', () => {
    const odd = group('odd', 'Citrus Rush', [record({ caffeineMgPer100Ml: 32 }), record({ caffeineMgPer100Ml: 80 })]);
    const ok = group('ok', 'Mango', [record({ caffeineMgPer100Ml: 32 }), record({ caffeineMgPer100Ml: 30 })]);
    expect(findCaffeineSpread([odd, ok]).map((g) => g.key)).toEqual(['odd']);
  });

  it('keeps the most complete record when merging duplicates', () => {
    const sparse = record({ offCode: 'a', caffeineMgPer100Ml: null, uniqueScans: 2, countries: ['CA'] });
    const full = record({ offCode: 'b', uniqueScans: 3 });
    const { records } = mergeDuplicates([sparse, full]);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ offCode: 'b', uniqueScans: 5, countries: ['CA', 'US'] });
  });
});

describe('factual tags (D-33)', () => {
  it('marks a drink discontinued only when every barcode is obsolete', () => {
    const all = toCatalog([group('a', 'A', [record({ obsolete: true }), record({ gtin: '00081234000028' as ProductRecord['gtin'], obsolete: true })])]);
    const some = toCatalog([group('b', 'B', [record({ obsolete: true }), record({ gtin: '00081234000028' as ProductRecord['gtin'] })])]);
    expect(all.drinks[0]?.status).toBe('discontinued');
    expect(some.drinks[0]?.status).toBe('active');
  });

  it('marks a limited edition when any barcode says so outright', () => {
    const c = toCatalog([group('c', 'C', [record({}), record({ gtin: '00081234000028' as ProductRecord['gtin'], limitedEdition: true })])]);
    expect(c.drinks[0]?.limitedEdition).toBe(true);
    expect(toCatalog([group('d', 'D', [record({})])]).drinks[0]?.limitedEdition).toBe(false);
  });

  it('never carries a rarity tier', () => {
    expect(toCatalog([group('e', 'E', [record({})])]).drinks[0]).not.toHaveProperty('rarity');
  });
});

describe('images', () => {
  it('pads short codes to 13 digits for the image folder', () => {
    expect(imageFolder('90162602')).toBe('000/009/016/2602');
    expect(imageFolder('5061013962506')).toBe('506/101/396/2506');
  });

  it('returns null without a credited front image', () => {
    const noUploader = OffProduct.parse({ code: '1', images: { '1': {}, front_en: { imgid: '1', rev: '2' } } });
    expect(selectFrontImage(noUploader)).toBeNull();
    expect(selectFrontImage(OffProduct.parse({ code: '1' }))).toBeNull();
  });

  it('falls back to the front image in the product language', () => {
    const p = OffProduct.parse({
      code: '3760000000017',
      lang: 'fr',
      images: { '3': { uploader: 'someone', sizes: { full: { w: 500, h: 800 } } }, front_fr: { imgid: 3, rev: 7 } },
    });
    expect(selectFrontImage(p)?.url).toBe('https://images.openfoodfacts.org/images/products/376/000/000/0017/front_fr.7.full.jpg');
  });
});

describe('resolveUnknownSugar', () => {
  it('puts a barcode with no sugar signal with its known sugar-free siblings', () => {
    const known = record({ offCode: 'a', sugarFree: true, sugarFreeKnown: true });
    const unknown = record({ offCode: 'b', sugarFree: false, sugarFreeKnown: false });
    expect(resolveUnknownSugar([known, unknown]).map((r) => r.sugarFree)).toEqual([true, true]);
  });

  it('defaults to regular when no sibling says anything', () => {
    const unknown = record({ sugarFree: false, sugarFreeKnown: false });
    expect(resolveUnknownSugar([unknown])[0]!.sugarFree).toBe(false);
  });

  it('uses one brand display name across all drinks', () => {
    const a = record({ offCode: 'a', gtin: '00081234000011' as ProductRecord['gtin'], brand: { key: 'halden', name: 'HALDEN' } });
    const b = record({
      offCode: 'b',
      gtin: '00081234000028' as ProductRecord['gtin'],
      flavorKey: 'mango',
      flavor: 'Mango',
      brand: { key: 'halden', name: 'Halden' },
    });
    expect(new Set(groupDrinks([a, b]).map((g) => g.brand.name))).toEqual(new Set(['Halden']));
  });
});

describe('image size', () => {
  it('uses the selected crop, which is what the URL serves', () => {
    const p = OffProduct.parse({
      code: '3760000000017',
      images: {
        '1': { uploader: 'someone', sizes: { full: { w: 3000, h: 4000 } } },
        front_en: { imgid: '1', rev: '2', sizes: { full: { w: 300, h: 380 } } },
      },
    });
    expect(selectFrontImage(p)).toMatchObject({ width: 300, height: 380 });
  });
});
