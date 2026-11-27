/**
 * Can colors for the illustrated card (D-10, D-34, #28). Catalog data, not UI styling: the app
 * draws the can from them, and text on the band (`secondary`) uses `readableTextOn`.
 * First match wins:
 * 1. sampled from the drink's own photo (`npm run colors:sample`, data/out/colors-us.json);
 * 2. a flavor-keyword palette (`../colors/keywords`);
 * 3. the brand palette: one muted palette per brand, picked by a stable hash.
 * Fallback palettes for a sugar-free drink swap primary and secondary so it reads as the light can.
 */
import { keywordPalette } from '../colors/keywords';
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

const lightCan = (p: CanColors, sugarFree: boolean): CanColors => (sugarFree ? { primary: p.secondary, secondary: p.primary, accent: p.accent } : p);

/** The brand palette (the old placeholder): same brand, same palette. */
export function placeholderColors(drink: Pick<CatalogDrink, 'brandKey' | 'sugarFree'>): CanColors {
  return lightCan(PALETTES[hash(drink.brandKey) % PALETTES.length]!, drink.sugarFree);
}

/** Sampled photo colors, keyed by drink key. */
export type SampledColors = Record<string, CanColors>;

export function drinkColors(
  drink: Pick<CatalogDrink, 'key' | 'brandKey' | 'flavor' | 'sugarFree'>,
  sampled: SampledColors = {},
): CanColors & { source: ColorSource } {
  const photo = sampled[drink.key];
  if (photo) return { ...photo, source: 'photo' };
  const keyword = keywordPalette(drink.flavor);
  if (keyword) return { ...lightCan(keyword, drink.sugarFree), source: 'keyword' };
  return { ...placeholderColors(drink), source: 'brand' };
}
