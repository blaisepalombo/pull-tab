import { describe, expect, it } from 'vitest';
import { cleanupReport } from '../src/cleanupReport';
import type { DrinkGroup } from '../src/group';
import { chooseName, fixCaffeine, fixSugar, hasForeignGenericWords, hasUsPrefix, trustedCountries } from '../src/normalize/cleanup';
import { deriveFlavor } from '../src/normalize/flavor';
import { toProductRecord } from '../src/product';
import type { ProductRecord } from '../src/types';

describe('foreign and generic names', () => {
  it('spots generic energy-drink and package words in other languages', () => {
    expect(hasForeignGenericWords('Energy energetický nápoj vratná plechovka')).toBe(true);
    expect(hasForeignGenericWords('Bebida Energética')).toBe(true);
    expect(hasForeignGenericWords('Boisson énergisante')).toBe(true);
    expect(hasForeignGenericWords('ENERGIAITAL')).toBe(true);
    expect(hasForeignGenericWords('Citrus Rush')).toBe(false);
    expect(hasForeignGenericWords('Vital Berry')).toBe(false); // whole words only
  });

  it('prefers a name field that is not a foreign generic description', () => {
    expect(chooseName(['Boisson énergisante', 'Halden Citrus Rush'])).toEqual({ name: 'Halden Citrus Rush', actions: ['name_rederived'] });
    expect(chooseName(['Halden Citrus Rush', 'Boisson énergisante'])).toEqual({ name: 'Halden Citrus Rush', actions: [] });
    expect(chooseName(['Bebida Energética', undefined])).toEqual({ name: 'Bebida Energética', actions: [] });
  });

  it('strips foreign generic words from the flavor', () => {
    expect(deriveFlavor('Halden energetický nápoj Mango', ['Halden'])).toBe('Mango');
    expect(deriveFlavor('Energy energetický nápoj vratná plechovka', ['Halden'])).toBe('Original');
  });
});

describe('nutrition plausibility (D-30)', () => {
  it('keeps plausible caffeine', () => {
    expect(fixCaffeine(32, 473)).toEqual({ value: 32, action: null });
    expect(fixCaffeine(350, 57)).toEqual({ value: 350, action: null }); // a 200 mg shot
    expect(fixCaffeine(null, 473)).toEqual({ value: null, action: null });
    expect(fixCaffeine(200, null)).toEqual({ value: 200, action: null });
  });

  it('recovers a per-can caffeine amount entered as per 100 ml', () => {
    expect(fixCaffeine(200, 473)).toEqual({ value: 42.3, action: 'caffeine_fixed' });
  });

  it('nulls caffeine that is too high and not a per-can amount', () => {
    expect(fixCaffeine(63.4, 710)).toEqual({ value: null, action: 'caffeine_nulled' });
  });

  it('recovers or nulls sugar above what a drink can hold', () => {
    expect(fixSugar(11, 473)).toEqual({ value: 11, action: null });
    expect(fixSugar(26, 250)).toEqual({ value: 10.4, action: 'sugar_fixed' });
    expect(fixSugar(21, null)).toEqual({ value: null, action: 'sugar_nulled' });
    expect(fixSugar(30, 100)).toEqual({ value: null, action: 'sugar_nulled' });
    // Per-can values above 30 g reach the recovery too (Monster 12 oz: 41 g).
    expect(fixSugar(41, 355)).toEqual({ value: 11.5, action: 'sugar_fixed' });
  });
});

describe('US set membership (D-05)', () => {
  it('knows US and Canada GS1 prefixes', () => {
    expect(hasUsPrefix('00081234000011')).toBe(true); // UPC-A
    expect(hasUsPrefix('01390000000000')).toBe(true);
    expect(hasUsPrefix('05060896624235')).toBe(false); // UK
    expect(hasUsPrefix('08402001042850')).toBe(false); // Spain
    expect(hasUsPrefix('07541234567890')).toBe(true); // Canada
  });

  it('drops a stray US tag from a foreign barcode sold elsewhere, keeps US-only imports', () => {
    expect(trustedCountries('05060896624235', ['SK', 'US'])).toEqual({ countries: ['SK'], actions: ['us_tag_dropped'] });
    expect(trustedCountries('04061458000000', ['US'])).toEqual({ countries: ['US'], actions: [] });
    expect(trustedCountries('00081234000011', ['CA', 'US'])).toEqual({ countries: ['CA', 'US'], actions: [] });
  });
});

describe('toProductRecord cleanup', () => {
  it('applies the rules and records what it did', () => {
    const result = toProductRecord({
      code: '8402001042850',
      product_name: 'Bebida Energética',
      brands: 'Halden',
      countries_tags: ['en:spain', 'en:united-states'],
      quantity: '250 ml',
      nutriments: { sugars_100g: 26 },
    });
    expect(result.kind).toBe('ok');
    if (result.kind !== 'ok') return;
    expect(result.record).toMatchObject({ flavor: 'Original', countries: ['ES'], sugarGPer100Ml: 10.4 });
    expect(result.record.cleanup).toEqual(['generic_name', 'sugar_fixed', 'us_tag_dropped']);
  });
});

describe('cleanupReport', () => {
  const rec = (gtin: string, cleanup: ProductRecord['cleanup']) => ({ gtin, productName: 'x', cleanup }) as unknown as ProductRecord;
  const group = (key: string, records: ProductRecord[]) =>
    ({ key, brand: { key: 'halden', name: 'Halden' }, flavor: key, sugarFree: false, records }) as unknown as DrinkGroup;

  it('sorts changed barcodes into removed, flagged and fixed', () => {
    const gone = group('Gone', [rec('1', ['us_tag_dropped'])]);
    const look = group('Look', [rec('2', ['sugar_nulled']), rec('3', [])]);
    const fixed = group('Fixed', [rec('4', ['caffeine_fixed'])]);
    const r = cleanupReport([gone, look, fixed], [look, fixed]);
    expect(r.removed.map((i) => i.gtin)).toEqual(['1']);
    expect(r.flagged.map((i) => i.gtin)).toEqual(['2']);
    expect(r.fixed.map((i) => i.gtin)).toEqual(['4']);
    expect(r.barcodes).toEqual({ us_tag_dropped: 1, sugar_nulled: 1, caffeine_fixed: 1 });
  });
});
