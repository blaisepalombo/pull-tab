import { contrastRatio, paper } from '@app/shared/tokens';
import type { Drink, Variant } from '@app/shared/types';
import { demoCatalog } from '../data/seed/demoCatalog';
import { canPalette } from './canColors';
import { creditLine } from './credit';
import { drinkFacts } from './drinkFacts';

const drink = (no: number): Drink => demoCatalog.drinks.find((d) => d.catalogNumber === no)!;
const variantsOf = (d: Drink) => demoCatalog.variants.filter((v) => v.drinkId === d.id);

describe('canPalette', () => {
  it('takes body and band from the drink colors', () => {
    const p = canPalette({ primary: '#0F3D2E', secondary: '#C8F04A', accent: '#C8F04A' });
    expect(p).toMatchObject({ body: '#0F3D2E', band: '#C8F04A', mark: '#0F3D2E' });
  });

  it('uses a light mark on a dark band with a dark body', () => {
    const p = canPalette({ primary: '#120A2A', secondary: '#7B3CFF', accent: '#7B3CFF' });
    expect(p.mark).toBe(paper.card);
  });

  it('picks the more readable mark for every demo drink', () => {
    for (const d of demoCatalog.drinks) {
      const p = canPalette(d.colors);
      const neutral = contrastRatio(d.colors.primary, paper.text) >= contrastRatio(d.colors.primary, paper.card) ? paper.text : paper.card;
      const best = Math.max(contrastRatio(p.band, d.colors.primary), contrastRatio(p.band, neutral));
      expect(contrastRatio(p.band, p.mark)).toBeCloseTo(best, 5);
    }
  });
});

describe('drinkFacts', () => {
  it('lists units precisely and counts barcodes, including multipacks', () => {
    const d = drink(88);
    const facts = drinkFacts(d, variantsOf(d));
    expect(facts).toEqual({
      caffeine: '160 mg',
      sugar: '0 g',
      sizes: '12 · 16 fl oz · 4-pack',
      barcodes: '3 on file',
    });
  });

  it('shows ml outside the US (D-31)', () => {
    const d = drink(88);
    expect(drinkFacts(d, variantsOf(d), 'GB').sizes).toBe('355 · 473 ml · 4-pack');
  });

  it('labels a variant with no size instead of guessing (D-30)', () => {
    const d = drink(412);
    // The shared type becomes `number | null` with the catalog import; build that shape here.
    const sizeless = variantsOf(d).map((v) => ({ ...v, sizeMl: null }) as unknown as Variant);
    expect(drinkFacts(d, sizeless).sizes).toBe('Size not listed');
    const mixed = [variantsOf(d)[0]!, { ...variantsOf(d)[1]!, sizeMl: null } as unknown as Variant];
    expect(drinkFacts(d, mixed).sizes).toBe('12 fl oz · size not listed');
  });

  it('says when nutrition data is missing', () => {
    const d = { ...drink(412), sugarFree: false };
    const facts = drinkFacts(d, variantsOf(d).map((v) => ({ ...v, caffeineMg: null, sugarG: null })));
    expect(facts.caffeine).toBe('Not on file');
    expect(facts.sugar).toBe('Not on file');
  });

  it('says "Sugar-free" for a sugar-free drink with no sugar amount, and the amount when there is one', () => {
    const d = { ...drink(412), sugarFree: true };
    expect(drinkFacts(d, variantsOf(d).map((v) => ({ ...v, sugarG: null }))).sugar).toBe('Sugar-free');
    expect(drinkFacts(d, variantsOf(d).map((v) => ({ ...v, sugarG: 0 }))).sugar).toBe('0 g');
  });
});

describe('creditLine', () => {
  it('credits the illustration when there is no photo (D-10)', () => {
    expect(creditLine(drink(412))).toBe('Illustration by Pull Tab · Data from the Pull Tab catalog');
  });

  it('credits the photographer and Open Food Facts (D-07)', () => {
    const d: Drink = {
      ...drink(412),
      source: 'openfoodfacts',
      image: { url: 'https://example.test/a.jpg', source: 'openfoodfacts', author: 'kiliweb', license: 'CC-BY-SA-3.0', sourceUrl: null, quality: 0.9 },
    };
    expect(creditLine(d)).toBe('Photo by kiliweb (CC-BY-SA-3.0) · Nutrition data from Open Food Facts contributors (ODbL)');
  });
});
