/**
 * What the visible face of the can looks like, measured on the can's own pixels (main mask) at the
 * model's 1024² resolution. Two gate checks use it:
 * - back of the can: a nutrition or ingredient panel is dense small dark-on-light text with little
 *   color, unlike a front label's large logo and color fields;
 * - washed out: an over-exposed or hazy photo has a narrow brightness range.
 */
import type { Gray } from './mask';

/** Laplacian magnitude above which a pixel counts as a fine edge (text strokes). */
export const TEXT_EDGE = 60;

export interface Appearance {
  /** Share of interior can pixels on a strong fine edge. */
  textDensity: number;
  /** Mean HSV-style saturation (max − min) / max over the can pixels, 0-1. */
  saturation: number;
  /** Luma spread between the 2nd and 98th percentile, 0-255. */
  lumaRange: number;
}

const luma = (rgb: Uint8Array, i: number) => 0.299 * rgb[i * 3]! + 0.587 * rgb[i * 3 + 1]! + 0.114 * rgb[i * 3 + 2]!;

export function appearance(rgb: Uint8Array, mask: Gray, threshold = 128): Appearance {
  const { width, height, data } = mask;
  const lumas: number[] = [];
  let satSum = 0;
  let interior = 0;
  let edges = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      if (data[i]! < threshold) continue;
      const r = rgb[i * 3]!;
      const g = rgb[i * 3 + 1]!;
      const b = rgb[i * 3 + 2]!;
      const max = Math.max(r, g, b);
      satSum += max === 0 ? 0 : (max - Math.min(r, g, b)) / max;
      const l = luma(rgb, i);
      lumas.push(l);
      // Only pixels whose neighbors are all can, so the cutout's own outline isn't counted as text.
      if (data[i - 1]! < threshold || data[i + 1]! < threshold || data[i - width]! < threshold || data[i + width]! < threshold) continue;
      interior++;
      const lap = 4 * l - luma(rgb, i - 1) - luma(rgb, i + 1) - luma(rgb, i - width) - luma(rgb, i + width);
      if (Math.abs(lap) > TEXT_EDGE) edges++;
    }
  }
  if (lumas.length === 0) return { textDensity: 0, saturation: 0, lumaRange: 0 };
  lumas.sort((a, b) => a - b);
  const at = (p: number) => lumas[Math.min(lumas.length - 1, Math.floor(p * lumas.length))]!;
  return {
    textDensity: interior === 0 ? 0 : edges / interior,
    saturation: satSum / lumas.length,
    lumaRange: at(0.98) - at(0.02),
  };
}

/** Catalog words for products that are not a can or bottle you drink from. */
const NOT_A_CAN_WORDS = /\b(concentrate|powder|drink mix|mix|tub|servings|scoops?)\b/i;
/** The largest US energy drink cans are 24 fl oz (710 ml); anything bigger is a jug or a concentrate. */
export const MAX_CAN_ML = 750;

/** From catalog data alone: the product is not a single can or bottle (a tub, a concentrate, a jug). */
export function notACan(flavor: string, sizesMl: (number | null)[]): boolean {
  return NOT_A_CAN_WORDS.test(flavor) || sizesMl.some((s) => s !== null && s > MAX_CAN_ML);
}
