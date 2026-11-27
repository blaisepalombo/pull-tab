import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { canPixels, colorsFromPhoto } from '../src/colors/fromPhoto';
import { keywordPalette, KEYWORD_PALETTES } from '../src/colors/keywords';
import { distance, hex, oklabToRgb, rgbToOklab } from '../src/colors/oklab';
import { kmeans, sampleColors } from '../src/colors/sample';
import type { Gray } from '../src/images/mask';
import { MODEL_SIZE } from '../src/images/segment';
import { colorSkipReason } from '../src/colors/eligibility';
import { parseColorManifest } from '../src/colors/manifest';
import type { RejectReason } from '../src/images/gate';
import type { ImageEntry } from '../src/images/manifest';
import { EMPTY_REVIEW } from '../src/images/review';
import { drinkColors, placeholderColors } from '../src/load/colors';

/** Interleaved RGB for a list of [color, count] runs. */
function pixels(runs: [[number, number, number], number][]): Uint8Array {
  const out: number[] = [];
  for (const [[r, g, b], n] of runs) for (let i = 0; i < n; i++) out.push(r, g, b);
  return Uint8Array.from(out);
}

const near = (hexColor: string, rgb: [number, number, number], tolerance = 0.05) => {
  const h = hexColor.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
  return distance(rgbToOklab(r, g, b), rgbToOklab(...rgb)) < tolerance;
};

describe('OKLab', () => {
  it('round-trips sRGB', () => {
    for (const rgb of [[0, 0, 0], [255, 255, 255], [208, 32, 32], [40, 180, 60], [30, 60, 200]] as [number, number, number][]) {
      expect(oklabToRgb(rgbToOklab(...rgb))).toEqual(rgb);
    }
    expect(hex([255, 0, 16])).toBe('#FF0010');
  });
});

describe('sampleColors', () => {
  it('takes the biggest color as the body, a distinct one as the band and the most colorful rest as the accent', () => {
    const can = pixels([
      [[200, 20, 30], 6000], // red body
      [[245, 240, 230], 2500], // cream band
      [[240, 190, 20], 700], // gold accent
      [[60, 60, 60], 300], // grey text
    ]);
    const c = sampleColors(can)!;
    expect(near(c.primary, [200, 20, 30])).toBe(true);
    expect(near(c.secondary, [245, 240, 230])).toBe(true);
    expect(near(c.accent, [240, 190, 20])).toBe(true);
  });

  it('ignores specular glare and deep shadow on a colored can', () => {
    const can = pixels([
      [[30, 60, 200], 5000], // blue body
      [[255, 255, 255], 1000], // glare
      [[2, 2, 2], 500], // shadow
      [[250, 210, 40], 1500], // yellow band
    ]);
    const c = sampleColors(can)!;
    expect(near(c.primary, [30, 60, 200])).toBe(true);
    expect(near(c.secondary, [250, 210, 40])).toBe(true);
  });

  it('keeps black for a can that really is black', () => {
    const c = sampleColors(pixels([[[10, 10, 10], 8000], [[120, 200, 40], 1500]]))!;
    expect(near(c.primary, [10, 10, 10], 0.06)).toBe(true);
    expect(near(c.secondary, [120, 200, 40])).toBe(true);
  });

  it('gives a one-color can a lighter or darker band of the same color', () => {
    const c = sampleColors(pixels([[[200, 20, 30], 5000]]))!;
    expect(c.secondary).not.toBe(c.primary);
  });

  it('is deterministic and needs enough pixels', () => {
    const can = pixels([[[200, 20, 30], 3000], [[20, 160, 90], 1000]]);
    expect(sampleColors(can)).toEqual(sampleColors(can));
    expect(sampleColors(pixels([[[1, 2, 3], 10]]))).toBeNull();
    expect(kmeans([])).toEqual([]);
  });
});

describe('colorsFromPhoto', () => {
  it('samples only the can region of a fixture photo', async () => {
    // A grey background with a green can (x 200-399) that has a white band in its middle.
    const W = 600;
    const H = 900;
    const raw = Buffer.alloc(W * H * 3, 128);
    for (let y = 150; y < 750; y++) {
      for (let x = 200; x < 400; x++) raw.set(y >= 400 && y < 500 ? [240, 240, 240] : [40, 170, 60], (y * W + x) * 3);
    }
    const photo = await sharp(raw, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
    const segment = async (): Promise<Gray> => {
      const data = new Uint8Array(MODEL_SIZE * MODEL_SIZE);
      for (let y = 0; y < MODEL_SIZE; y++) {
        for (let x = 0; x < MODEL_SIZE; x++) {
          const px = (x * W) / MODEL_SIZE;
          const py = (y * H) / MODEL_SIZE;
          if (px >= 205 && px < 395 && py >= 155 && py < 745) data[y * MODEL_SIZE + x] = 255;
        }
      }
      return { width: MODEL_SIZE, height: MODEL_SIZE, data };
    };
    const c = (await colorsFromPhoto(photo, segment))!;
    expect(near(c.primary, [40, 170, 60])).toBe(true);
    expect(near(c.secondary, [240, 240, 240], 0.06)).toBe(true);
    // The grey background never shows up.
    expect([c.primary, c.secondary].some((h) => near(h, [128, 128, 128], 0.03))).toBe(false);
  });

  it('keeps only pixels the mask is sure about', () => {
    const rgb = Uint8Array.from([1, 1, 1, 2, 2, 2, 3, 3, 3]);
    const mask: Gray = { width: 3, height: 1, data: Uint8Array.from([255, 150, 230]) };
    expect([...canPixels(rgb, mask)]).toEqual([1, 1, 1, 3, 3, 3]);
  });
});

describe('keyword palettes', () => {
  it('maps flavor words to palettes, specific phrases first', () => {
    expect(keywordPalette('Blue Raspberry')).toBe(KEYWORD_PALETTES[0]!.palette);
    expect(keywordPalette('Blue Razz Ice')).toBe(KEYWORD_PALETTES[0]!.palette);
    expect(keywordPalette('Black Cherry')!.primary).toBe('#5A0F1E');
    expect(keywordPalette('Cherry Lime')!.primary).toBe('#B3122E'); // first match: cherry before lime
    expect(keywordPalette('Watermelon Lime')!.secondary).toBe('#2E8B3E');
    expect(keywordPalette('Grape Slush')!.primary).toBe('#5B2A86');
    expect(keywordPalette('Mango Loco')!.primary).toBe('#F28A1E');
    expect(keywordPalette('Pineapple Twist')!.primary).toBe('#F5D531');
    expect(keywordPalette('Tropical Vibe')!.primary).toBe('#17A3A0');
    expect(keywordPalette('Cola')!.primary).toBe('#5B3A22');
  });

  it('leaves Original, Classic and unknown flavors to the brand palette', () => {
    expect(keywordPalette('Original')).toBeNull();
    expect(keywordPalette('Classic')).toBeNull();
    expect(keywordPalette('Mystery Flavor')).toBeNull();
  });

  it('uses valid hex colors', () => {
    for (const { palette } of KEYWORD_PALETTES) {
      for (const c of Object.values(palette)) expect(c).toMatch(/^#[0-9A-F]{6}$/);
    }
  });
});

describe('drinkColors', () => {
  const PHOTO = 'https://images.openfoodfacts.org/images/products/1/front_en.1.full.jpg';
  const image = { url: PHOTO, source: 'openfoodfacts' as const, author: 'a', license: 'CC-BY-SA-3.0', sourceUrl: null, quality: null, width: 1, height: 1 };
  const drink = { key: 'halden|cherry|reg', brandKey: 'halden', flavor: 'Cherry', sugarFree: false, image };

  it('prefers the photo, then the flavor keyword, then the brand palette', () => {
    const sampled = { 'halden|cherry|reg': { primary: '#111111', secondary: '#EEEEEE', accent: '#FF0000', imageUrl: PHOTO } };
    expect(drinkColors(drink, sampled)).toEqual({ primary: '#111111', secondary: '#EEEEEE', accent: '#FF0000', source: 'photo' });
    expect(drinkColors(drink)).toMatchObject({ primary: '#B3122E', source: 'keyword' });
    expect(drinkColors({ ...drink, flavor: 'Original' })).toEqual({ ...placeholderColors(drink), source: 'brand' });
  });

  it('ignores photo colors sampled from a photo the drink no longer uses', () => {
    const stale = { 'halden|cherry|reg': { primary: '#111111', secondary: '#EEEEEE', accent: '#FF0000', imageUrl: PHOTO.replace('.1.', '.2.') } };
    expect(drinkColors(drink, stale).source).toBe('keyword');
  });

  it('gives sugar-free fallbacks a light can: a pale body with the flavor color as the band', () => {
    const lightness = (h: string) => rgbToOklab(...([1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number])).L;
    const regular = drinkColors(drink);
    const sf = drinkColors({ ...drink, key: 'halden|cherry|sf', sugarFree: true });
    expect(sf).toMatchObject({ secondary: regular.primary, source: 'keyword' });
    expect(lightness(sf.primary)).toBeGreaterThan(0.9);
    expect(lightness(sf.primary)).toBeGreaterThan(lightness(regular.primary));
    // Dark keyword bands (blue raspberry, gold) no longer turn into a dark body.
    const gold = drinkColors({ ...drink, flavor: 'Gold', sugarFree: true });
    expect(lightness(gold.primary)).toBeGreaterThan(0.9);
    const brand = drinkColors({ ...drink, flavor: 'Original', sugarFree: true });
    expect(lightness(brand.primary)).toBeGreaterThan(0.9);
  });
});

describe('which photos give colors', () => {
  const URL = 'https://images.openfoodfacts.org/images/products/1/front_en.1.full.jpg';
  const entry = (reasons: RejectReason[], drinkKey = 'k'): ImageEntry =>
    ({ drinkKey, reasons, originalUrl: URL, status: reasons.length ? 'rejected' : 'passed' }) as unknown as ImageEntry;
  const skip = (e: ImageEntry | undefined, review = EMPTY_REVIEW, key = e?.drinkKey ?? 'k', url = URL) => colorSkipReason(key, url, e, review);

  it('uses photos rejected for how they were taken', () => {
    expect(skip(entry(['cropped', 'hand_in_frame', 'not_upright', 'blurry']))).toBeNull();
    expect(skip(undefined)).toBeNull();
  });

  it('skips photos of something other than the can front', () => {
    for (const r of ['back_label', 'packaging', 'several_products', 'not_a_can'] as RejectReason[]) {
      expect(skip(entry([r]))).toContain(r);
    }
  });

  it('skips owner vetoes that say the photo is not the can front, but not other vetoes', () => {
    const review = { approvedManifestSha256: null, rejected: { a: 'back of the can: nutrition panel', b: 'powder tub, not a can', c: 'finger beside the can' } };
    expect(skip(entry([], 'a'), review)).toContain('owner veto');
    expect(skip(entry([], 'b'), review)).toContain('owner veto');
    expect(skip(entry([], 'c'), review)).toBeNull();
    // Vetoes apply before the gate has run (no images-us.json entry).
    expect(skip(undefined, review, 'a')).toContain('owner veto');
  });

  it('only trusts a gate verdict about the photo the drink still uses', () => {
    expect(skip(entry(['back_label']), EMPTY_REVIEW, 'k', URL.replace('.1.', '.2.'))).toBeNull();
  });
});

describe('colors manifest', () => {
  it('accepts hex colors and rejects anything else', () => {
    const ok = { generatedAt: 'x', model: 'm', colors: { k: { primary: '#112233', secondary: '#AABBCC', accent: '#000000', imageUrl: 'u' } }, skipped: {} };
    expect(parseColorManifest(JSON.stringify(ok)).colors['k']!.primary).toBe('#112233');
    const bad = { ...ok, colors: { k: { ...ok.colors.k, primary: 'red' } } };
    expect(() => parseColorManifest(JSON.stringify(bad))).toThrow(/bad entry/);
  });
});
