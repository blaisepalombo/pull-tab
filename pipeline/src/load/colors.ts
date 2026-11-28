/**
 * Can colors for the illustrated card (D-10, D-34, #28). Catalog data, not UI styling: the app
 * draws the can from them, and text on the band (`secondary`) uses `readableTextOn`.
 * First match wins:
 * 1. sampled from the drink's own photo (`npm run colors:sample`, data/out/colors-us.json);
 * 2. a flavor-keyword palette (`../colors/keywords`);
 * 3. the brand palette: one muted palette per brand, picked by a stable hash.
 * A sugar-free drink without photo colors gets the light can: a pale body with the palette's color as the band.
 */
import { fallbackColors } from '@app/shared/catalog/colors';
import type { SampledEntry } from '../colors/manifest';
import type { CanColors } from '../colors/sample';
import type { CatalogDrink } from '../types';

export { lightCan, paleTint, placeholderColors } from '@app/shared/catalog/colors';
export type { CanColors };

export type ColorSource = 'photo' | 'keyword' | 'brand';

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
  return fallbackColors(drink);
}
