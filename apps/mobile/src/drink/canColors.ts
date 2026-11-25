import type { DrinkColors } from '@app/shared/types';
import { can, paper, readableTextOn } from '@app/shared/tokens';

export interface CanPalette {
  body: string;
  band: string;
  /** The brand mark printed on the band. */
  mark: string;
  rim: string;
  highlight: string;
}

/**
 * Colors for the illustrated can (D-10), all taken from the drink's own colors.
 * The mark is either the body color or a neutral that contrasts with the body,
 * whichever reads better on the band.
 */
export function canPalette(colors: DrinkColors): CanPalette {
  const body = colors.primary;
  const band = colors.secondary;
  const neutral = readableTextOn(body, paper.text, paper.card);
  return { body, band, mark: readableTextOn(band, body, neutral), rim: can.metal, highlight: can.highlight };
}
