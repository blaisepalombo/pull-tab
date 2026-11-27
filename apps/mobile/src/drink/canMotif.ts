import type { BandPosition } from './canShape';

/**
 * One simple element per brand, so a brand's cans read as a family (#28). Chosen by a
 * stable hash of the brand id: the same brand always gets the same motif on every phone.
 */
export type MotifExtra = 'none' | 'stripe' | 'split' | 'topBlock';

export interface CanMotif {
  band: BandPosition;
  /**
   * - stripe: a thin accent line just under the band;
   * - split: the body below the band in the accent color (two-tone);
   * - topBlock: the body above the band in the accent color.
   */
  extra: MotifExtra;
}

const BANDS: readonly BandPosition[] = ['high', 'middle', 'low'];
const EXTRAS: readonly MotifExtra[] = ['none', 'stripe', 'split', 'topBlock'];

/** FNV-1a, 32-bit: small, fast and the same on every platform. */
export function stableHash(value: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function motifFor(brandId: string): CanMotif {
  const h = stableHash(brandId);
  return { band: BANDS[h % BANDS.length]!, extra: EXTRAS[Math.floor(h / BANDS.length) % EXTRAS.length]! };
}
