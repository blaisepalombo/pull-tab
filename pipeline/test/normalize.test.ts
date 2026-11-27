import { describe, expect, it } from 'vitest';
import { brandKey, canonicalBrand } from '../src/normalize/brand';
import { toRegionCodes } from '../src/normalize/countries';
import { deriveFlavor, detectSugarFree, flavorKey, isLimitedEdition } from '../src/normalize/flavor';
import { normalizeCode } from '../src/normalize/gtin';
import { isNotEnergyDrink } from '../src/normalize/kind';
import { perCan, readNutrition } from '../src/normalize/nutrition';
import { parsePack } from '../src/normalize/pack';
import { levenshtein, titleCase } from '../src/normalize/text';

describe('normalizeCode', () => {
  it('gives UPC-A and its EAN-13 form the same GTIN-14', () => {
    expect(normalizeCode('081234000011')).toEqual({ kind: 'ok', gtin: '00081234000011' });
    expect(normalizeCode('0081234000011')).toEqual({ kind: 'ok', gtin: '00081234000011' });
  });

  it('keeps an 8-digit code valid as EAN-8 and UPC-E aside with both readings', () => {
    expect(normalizeCode('01234565')).toEqual({ kind: 'ambiguous', candidates: ['00000001234565', '00012345000065'] });
  });

  it('rejects bad check digits, short codes and non-numeric codes', () => {
    expect(normalizeCode('0081234000012')).toEqual({ kind: 'rejected', reason: 'bad_check_digit' });
    expect(normalizeCode('12345')).toEqual({ kind: 'rejected', reason: 'bad_length' });
    expect(normalizeCode('abc')).toEqual({ kind: 'rejected', reason: 'non_numeric' });
  });
});

describe('brand', () => {
  it('ignores case, punctuation, trademark marks and corporate suffixes', () => {
    expect(brandKey('Halden Energy Drinks Inc.')).toBe('halden');
    expect(brandKey('HALDEN®')).toBe('halden');
    expect(brandKey('Volt-Fern Beverage Co.')).toBe('voltfern');
  });

  it('keeps a brand that is only a suffix word', () => {
    expect(brandKey('Energy')).toBe('energy');
  });

  it('uses the first listed brand, then brands_tags', () => {
    expect(canonicalBrand('Halden, Halden Holdings', undefined)).toEqual({ key: 'halden', name: 'Halden' });
    expect(canonicalBrand(undefined, ['xx:brightwake-labs'])).toEqual({ key: 'brightwakelabs', name: 'Brightwake Labs' });
    expect(canonicalBrand('', [])).toBeNull();
  });

  it('maps known aliases to one canonical brand', () => {
    const a = canonicalBrand('Monster Beverage Corporation', undefined);
    const b = canonicalBrand('MONSTER ENERGY', undefined);
    expect(a).toEqual(b);
    expect(a?.key).toBe('monster');
  });

  it('title-cases all-caps or lowercase names but keeps mixed case', () => {
    expect(titleCase('citrus rush')).toBe('Citrus Rush');
    expect(titleCase('McFizz')).toBe('McFizz');
  });
});

describe('parsePack', () => {
  it('reads "N x size" as a multipack of single cans', () => {
    expect(parsePack('4 x 473 ml', undefined)).toEqual({ packCount: 4, sizeMl: 473 });
    expect(parsePack(undefined, 'Citrus Rush 12x355ml')).toEqual({ packCount: 12, sizeMl: 355 });
  });

  it('converts fl oz, cl and litres', () => {
    expect(parsePack('16 fl oz', undefined)).toEqual({ packCount: 1, sizeMl: 473 });
    expect(parsePack('12oz', undefined)).toEqual({ packCount: 1, sizeMl: 355 });
    expect(parsePack('25 cl', undefined)).toEqual({ packCount: 1, sizeMl: 250 });
    expect(parsePack('0,5 l', undefined)).toEqual({ packCount: 1, sizeMl: 500 });
  });

  it('splits a pack total into the can size when the result is a standard can', () => {
    expect(parsePack('1.892 l', 'Citrus Rush 4pk')).toEqual({ packCount: 4, sizeMl: 473 });
  });

  it('does not split a size that is already a standard can', () => {
    expect(parsePack('473 ml', 'Citrus Rush 4 pack')).toEqual({ packCount: 4, sizeMl: 473 });
  });

  it('falls back to product_quantity, treating grams as millilitres', () => {
    expect(parsePack(undefined, 'Citrus Rush', 250, 'g')).toEqual({ packCount: 1, sizeMl: 250 });
  });

  it('returns a null size when nothing parses', () => {
    expect(parsePack('one can', 'Citrus Rush')).toEqual({ packCount: 1, sizeMl: null });
  });
});

describe('flavor', () => {
  it('removes the brand, sizes and filler words', () => {
    expect(deriveFlavor('Halden Energy Drink Citrus Rush 500ml', ['Halden'])).toBe('Citrus Rush');
    expect(deriveFlavor('VOLTFERN® Mango Drift 16 fl oz', ['Voltfern'])).toBe('Mango Drift');
  });

  it('removes sugar-free words so the sugar-free drink shares the flavor name', () => {
    expect(deriveFlavor('Halden Zero Sugar Citrus Rush', ['Halden'])).toBe('Citrus Rush');
  });

  it('falls back to Original when nothing is left', () => {
    expect(deriveFlavor('Halden Energy Drink 250 ml', ['Halden'])).toBe('Original');
  });

  it('only removes the brand as a whole word', () => {
    expect(deriveFlavor('Haldenberry Blast', ['Halden'])).toBe('Haldenberry Blast');
  });

  it('builds an order-independent flavor key', () => {
    expect(flavorKey('Mango Drift')).toBe(flavorKey('Drift Mango'));
    expect(flavorKey('Mango Drift')).toBe('drift-mango');
    expect(flavorKey('The Pink Edition')).toBe(flavorKey('Pink Edition'));
    expect(flavorKey('Juice Juice Punch')).toBe('juice-punch');
  });

  it('detects sugar-free from the name, labels or nutrition', () => {
    expect(detectSugarFree('Citrus Rush Zero')).toEqual({ sugarFree: true, conflict: false, known: true });
    expect(detectSugarFree('Citrus Rush', ['en:no-sugar'])).toEqual({ sugarFree: true, conflict: false, known: true });
    expect(detectSugarFree('Citrus Rush', [], [], 0.1)).toEqual({ sugarFree: true, conflict: false, known: true });
    expect(detectSugarFree('Citrus Rush', [], [], 11)).toEqual({ sugarFree: false, conflict: false, known: true });
    expect(detectSugarFree('Citrus Rush')).toEqual({ sugarFree: false, conflict: false, known: false });
  });

  it('does not treat "no added sugar" as sugar-free', () => {
    expect(detectSugarFree('Citrus Rush', ['en:no-added-sugar'])).toEqual({ sugarFree: false, conflict: false, known: false });
  });

  it('flags a sugar-free name with real sugar as a conflict', () => {
    expect(detectSugarFree('Citrus Rush Sugar Free', [], [], 11)).toEqual({ sugarFree: true, conflict: true, known: true });
  });

  it('marks a limited edition only when the product says so outright (D-33)', () => {
    expect(isLimitedEdition('Brightwake Limited Edition Frost')).toBe(true);
    expect(isLimitedEdition('Halden Limited-Release Plum')).toBe(true);
    expect(isLimitedEdition('Citrus Rush', ['en:limited-edition'])).toBe(true);
    expect(isLimitedEdition('Citrus Rush', ['en:limited-release'])).toBe(true);
    // Guesses no longer count: seasons, "edition" alone, "limited" alone, seasonal labels.
    expect(isLimitedEdition('Citrus Rush', ['en:seasonal-product'])).toBe(false);
    expect(isLimitedEdition('The Winter Edition Frost')).toBe(false);
    expect(isLimitedEdition('The Teal Edition')).toBe(false);
    expect(isLimitedEdition('Unlimited Energy')).toBe(false);
    expect(isLimitedEdition('Limited Calories Citrus')).toBe(false);
    expect(isLimitedEdition('Citrus Rush')).toBe(false);
    expect(isLimitedEdition('Brightwake Limited Editions Pack')).toBe(true);
    expect(isLimitedEdition('Non-Limited Edition Citrus')).toBe(false);
  });
});

describe('nutrition', () => {
  it('converts OFF grams per 100 g to mg and g per 100 ml', () => {
    expect(readNutrition({ caffeine_100g: 0.032, sugars_100g: 11 })).toEqual({
      caffeineMgPer100Ml: 32,
      sugarGPer100Ml: 11,
      caffeineImplausible: false,
    });
  });

  it('drops caffeine values that look like a unit mistake', () => {
    expect(readNutrition({ caffeine_100g: 32 })).toEqual({ caffeineMgPer100Ml: null, sugarGPer100Ml: null, caffeineImplausible: true });
  });

  it('treats missing, negative and non-numeric values as no data', () => {
    expect(readNutrition({ caffeine_100g: -1, sugars_100g: 'n/a' })).toEqual({
      caffeineMgPer100Ml: null,
      sugarGPer100Ml: null,
      caffeineImplausible: false,
    });
    expect(readNutrition(undefined).caffeineMgPer100Ml).toBeNull();
  });

  it('computes per-can amounts', () => {
    expect(perCan(32, 473)).toBe(151);
    expect(perCan(11, 355, 1)).toBe(39.1);
    expect(perCan(32, null)).toBeNull();
  });
});

describe('countries and text helpers', () => {
  it('maps OFF country tags to ISO codes and drops unknown ones', () => {
    expect(toRegionCodes(['en:united-states', 'en:canada', 'en:atlantis', 'en:united-states'])).toEqual(['CA', 'US']);
  });

  it('computes edit distance', () => {
    expect(levenshtein('citrus-rush', 'citrus-rsh')).toBe(1);
    expect(levenshtein('abc', 'abc')).toBe(0);
  });
});

describe('isNotEnergyDrink', () => {
  it('sets aside solid foods even with caffeine', () => {
    expect(isNotEnergyDrink(['en:snacks', 'en:energy-bars'], 'halden', 30)).toBe(true);
  });

  it('sets aside uncaffeinated waters, juices and known sports-drink brands', () => {
    expect(isNotEnergyDrink(['en:waters', 'en:flavored-waters'], 'halden', null)).toBe(true);
    expect(isNotEnergyDrink([], 'gatorade', 0)).toBe(true);
  });

  it('keeps caffeinated products filed under other drink categories', () => {
    expect(isNotEnergyDrink(['en:juices-and-nectars'], 'halden', 34)).toBe(false);
  });

  it('keeps an ordinary energy drink without caffeine data', () => {
    expect(isNotEnergyDrink(['en:energy-drinks'], 'halden', null)).toBe(false);
  });
});

describe('isNotEnergyDrink by name', () => {
  it('sets aside variety packs, powders, sticks and shakes', () => {
    expect(isNotEnergyDrink([], 'halden', 30, 'Citrus Rush Variety Pack')).toBe(true);
    expect(isNotEnergyDrink([], 'halden', 30, 'Energy Powder Stick Citrus')).toBe(true);
    expect(isNotEnergyDrink([], 'halden', null, 'Chocolate Protein Shake')).toBe(true);
    expect(isNotEnergyDrink([], 'halden', 30, 'Citrus Rush')).toBe(false);
  });
});
