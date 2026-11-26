/**
 * Placeholder can colors for the illustrated card (D-10) until the image pipeline
 * extracts real ones from approved photos (BRIEF → Catalog pipeline, step 3).
 * These are catalog data, not UI styling: the app draws the can from them.
 * One muted palette per brand, picked by a stable hash so re-runs don't change it.
 */
import type { CatalogDrink } from '../types';

export interface CanColors {
  primary: string;
  secondary: string;
  accent: string;
}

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

/** Same brand, same palette; a sugar-free drink swaps primary and secondary so it reads as the light can. */
export function placeholderColors(drink: Pick<CatalogDrink, 'brandKey' | 'sugarFree'>): CanColors {
  const p = PALETTES[hash(drink.brandKey) % PALETTES.length]!;
  return drink.sugarFree ? { primary: p.secondary, secondary: p.primary, accent: p.accent } : p;
}
