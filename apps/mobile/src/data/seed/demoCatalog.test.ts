import { isGtin14, normalizeGtin } from '@app/shared/gtin';
import { parseHex } from '@app/shared/tokens';
import { demoCatalog, demoDrinkId } from './demoCatalog';

const { brands, drinks, variants } = demoCatalog;

/** Real energy drink brands that must never appear in demo data (CLAUDE.md). */
const REAL_BRANDS = [
  'monster', 'red bull', 'rockstar', 'bang', 'celsius', 'reign', 'ghost', 'c4', 'alani', 'prime', 'nos',
  'full throttle', 'burn', 'relentless', '5-hour', 'venom', 'amp', 'xyience', 'g fuel', 'gfuel', 'zoa',
  'raze', 'bucked up', 'uptime', 'guru', 'rip it', 'joyburst', 'starbucks', 'coca-cola', 'pepsi',
];

describe('demo catalog', () => {
  it('has about 30 drinks', () => {
    expect(drinks.length).toBeGreaterThanOrEqual(28);
    expect(drinks.length).toBeLessThanOrEqual(36);
  });

  it('uses no real brand names', () => {
    for (const b of brands) {
      const name = b.name.toLowerCase();
      for (const real of REAL_BRANDS) expect(name).not.toContain(real);
    }
  });

  it('has unique ids and catalog numbers', () => {
    expect(new Set(drinks.map((d) => d.id)).size).toBe(drinks.length);
    expect(new Set(drinks.map((d) => d.catalogNumber)).size).toBe(drinks.length);
    expect(new Set(brands.map((b) => b.id)).size).toBe(brands.length);
    expect(demoDrinkId(412)).toBe(drinks.find((d) => d.catalogNumber === 412)?.id);
  });

  it('stores every barcode as a normalized GTIN-14 (D-03)', () => {
    for (const v of variants) {
      expect(isGtin14(v.gtin)).toBe(true);
      const result = normalizeGtin(v.gtin);
      expect(result.ok && result.gtin).toBe(v.gtin);
    }
    expect(new Set(variants.map((v) => v.gtin)).size).toBe(variants.length);
  });

  it('links every variant to a drink and every drink to a brand, with at least one single can', () => {
    const drinkIds = new Set(drinks.map((d) => d.id));
    const brandIds = new Set(brands.map((b) => b.id));
    for (const v of variants) expect(drinkIds.has(v.drinkId)).toBe(true);
    for (const d of drinks) {
      expect(brandIds.has(d.brandId)).toBe(true);
      expect(variants.some((v) => v.drinkId === d.id && v.packCount === 1)).toBe(true);
    }
  });

  it('has valid colors and factual tags only, and draws every can (no photos)', () => {
    for (const d of drinks) {
      for (const c of Object.values(d.colors)) expect(() => parseHex(c)).not.toThrow();
      expect(typeof d.limitedEdition).toBe('boolean');
      expect(['active', 'discontinued']).toContain(d.status);
      expect(d).not.toHaveProperty('rarity');
      expect(d.image).toBeNull();
    }
    expect(drinks.some((d) => d.limitedEdition)).toBe(true);
    expect(drinks.some((d) => d.status === 'discontinued')).toBe(true);
  });
});
