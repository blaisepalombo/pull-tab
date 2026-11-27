/**
 * Can colors for the illustrated card (D-10, D-34, #28). Catalog data, not UI styling: the app
 * draws the can from them, and text on the band (`secondary`) uses `readableTextOn`.
 * First match wins:
 * 1. sampled from the drink's own photo (`npm run colors:sample`, data/out/colors-us.json);
 * 2. a flavor-keyword palette (`../colors/keywords`);
 * 3. the brand palette: one muted palette per brand, picked by a stable hash.
 * A sugar-free drink without photo colors gets the light can: a pale body with the palette's color as the band.
 */
import { keywordPalette } from '../colors/keywords';
import type { SampledEntry } from '../colors/manifest';
import { hex, oklabToRgb, rgbToOklab } from '../colors/oklab';
import type { CanColors } from '../colors/sample';
import type { CatalogDrink } from '../types';

export type { CanColors };

export type ColorSource = 'photo' | 'keyword' | 'brand';

const PALETTES: CanColors[] = [
  { primary: '#2E5E8C', secondary: '#F2EFE6', accent: '#E8B04A' },
  { primary: '#3F5E3A', secondary: '#E9E4D4', accent: '#B7C95A' },
  { primary: '#8C2E2E', secondary: '#F2EFE6', accent: '#E8C34A' },
  { primary: '#3B2140', secondary: '#E8D9A8', accent: '#C9A6C7' },
  { primary: '#1F1F1F', secondary: '#E8792B', accent: '#F5D547' },
  { primary: '#5E7F8C', secondary: '#F2EFE6', accent: '#1F1F1F' },
  { primary: '#7A5A2E', secondary: '#F2E6CF', accent: '#3F5E3A' },
  { primary: '#C9D6DF', secondary: '#1F3A4D', accent: '#E8792B' },
];

/** FNV-1a: small, stable across runs and platforms. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** OKLab lightness and chroma share of a light can's body: a pale tint of the flavor color. */
const LIGHT_BODY_L = 0.94;
const LIGHT_BODY_CHROMA = 0.35;

/** A pale tint of a color, keeping its hue. */
export function paleTint(color: string): string {
  const h = color.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
  const c = rgbToOklab(r, g, b);
  return hex(oklabToRgb({ L: LIGHT_BODY_L, a: c.a * LIGHT_BODY_CHROMA, b: c.b * LIGHT_BODY_CHROMA }));
}

/** The light can for a sugar-free drink: a pale body, the flavor color as the band. */
export function lightCan(p: CanColors): CanColors {
  return { primary: paleTint(p.primary), secondary: p.primary, accent: p.accent };
}

/** The brand palette (the old placeholder): same brand, same palette. */
export function placeholderColors(drink: Pick<CatalogDrink, 'brandKey' | 'sugarFree'>): CanColors {
  const p = PALETTES[hash(drink.brandKey) % PALETTES.length]!;
  return drink.sugarFree ? lightCan(p) : p;
}

/** Sampled photo colors, keyed by drink key. */
export type SampledColors = Record<string, SampledEntry>;

export function drinkColors(
  drink: Pick<CatalogDrink, 'key' | 'brandKey' | 'flavor' | 'sugarFree' | 'image'>,
  sampled: SampledColors = {},
): CanColors & { source: ColorSource } {
  const photo = sampled[drink.key];
  // Colors from a photo the drink no longer uses are stale: rerun colors:sample.
  if (photo && photo.imageUrl === drink.image?.url) {
    return { primary: photo.primary, secondary: photo.secondary, accent: photo.accent, source: 'photo' };
  }
  const keyword = keywordPalette(drink.flavor);
  if (keyword) return { ...(drink.sugarFree ? lightCan(keyword) : keyword), source: 'keyword' };
  return { ...placeholderColors(drink), source: 'brand' };
}
