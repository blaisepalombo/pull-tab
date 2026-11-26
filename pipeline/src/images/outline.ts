/**
 * Outline checks for the quality gate: how much of the cutout sticks out past the can's straight
 * sides (fingers, a hand, a second item), and whether those protruding pixels are skin-colored.
 * A can or bottle seen straight on has a near-constant width; protrusions widen some rows.
 */
import type { Box, Gray } from './mask';

export interface Outline {
  /** Median foreground width per row, px (the can's body width). */
  bodyWidth: number;
  /** Share of foreground pixels outside the body's column band. */
  protrusion: number;
  /** Indices (row-major, mask coordinates) of the protruding pixels. */
  protruding: number[];
  /**
   * Share of the protrusion on its larger side (0.5-1). A hand sticks out on one side; a bottle's
   * curved shoulders stick out on both about equally.
   */
  oneSided: number;
  /** |lean|: 0 for an upright can, whatever the perspective. */
  tilt: number;
  /** Mean signed dx/dy of the two fitted sides; positive when the bottom sits right of the top. */
  lean: number;
  /** Foreground pixels of the rim or base rows (whichever is more off-center), where a finger over the can would be. */
  caps: number[];
  /** How far those cap pixels' centroid sits from the can's center line, as a share of body width. */
  capOffset: number;
}

/** Share of the subject's height, at the top and at the bottom, that counts as rim and base. */
export const CAP_TOP = 0.06;
export const CAP_BOTTOM = 0.04;

/** Pixels this far past a fitted side (as a share of body width, plus 2 px) count as protruding. */
export const SIDE_TOLERANCE = 0.015;

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
}

interface Line {
  a: number;
  b: number;
}

/** Least-squares x = a + b·y. */
function fitLine(points: [number, number][]): Line {
  const n = points.length;
  if (n === 0) return { a: 0, b: 0 };
  let sy = 0;
  let sx = 0;
  let syy = 0;
  let sxy = 0;
  for (const [y, x] of points) {
    sy += y;
    sx += x;
    syy += y * y;
    sxy += x * y;
  }
  const d = n * syy - sy * sy;
  const b = d === 0 ? 0 : (n * sxy - sx * sy) / d;
  return { a: (sx - b * sy) / n, b };
}

/**
 * A straight side of the can, fitted to the body rows (the middle 80% of the height, away from
 * the rims). Rows far from the median side position (fingers, a label edge) are left out first,
 * so a clump of finger rows can't drag the line toward itself.
 */
function fitSide(rows: [number, number][], limit: number): Line {
  const m = median(rows.map(([, x]) => x));
  const kept = rows.filter(([, x]) => Math.abs(x - m) <= limit);
  return fitLine(kept.length >= rows.length * 0.3 ? kept : rows);
}

export function outline(mask: Gray, box: Box, threshold = 128): Outline {
  const { width, data } = mask;
  const lefts: [number, number][] = [];
  const rights: [number, number][] = [];
  const widths: number[] = [];
  for (let y = box.y; y < box.y + box.h; y++) {
    let first = -1;
    let last = -1;
    for (let x = box.x; x < box.x + box.w; x++) {
      if (data[y * width + x]! >= threshold) {
        if (first < 0) first = x;
        last = x;
      }
    }
    if (first < 0) continue;
    widths.push(last - first + 1);
    const t = (y - box.y) / box.h;
    if (t >= 0.1 && t <= 0.9) {
      lefts.push([y, first]);
      rights.push([y, last]);
    }
  }
  const bodyWidth = median(widths);
  const tol = SIDE_TOLERANCE * bodyWidth + 2;
  const left = fitSide(lefts, 0.03 * bodyWidth + 2);
  const right = fitSide(rights, 0.03 * bodyWidth + 2);
  const protruding: number[] = [];
  let area = 0;
  let onLeft = 0;
  const capTop = box.y + Math.ceil(CAP_TOP * box.h);
  const capBottom = box.y + box.h - Math.ceil(CAP_BOTTOM * box.h);
  const top = { pixels: [] as number[], offset: 0 };
  const bottom = { pixels: [] as number[], offset: 0 };
  for (let y = box.y; y < box.y + box.h; y++) {
    const lo = left.a + left.b * y - tol;
    const hi = right.a + right.b * y + tol;
    const mid = (lo + hi) / 2;
    const cap = y < capTop ? top : y >= capBottom ? bottom : null;
    for (let x = box.x; x < box.x + box.w; x++) {
      const i = y * width + x;
      if (data[i]! < threshold) continue;
      area++;
      if (cap) {
        cap.pixels.push(i);
        cap.offset += x - mid;
      }
      if (x < lo) onLeft++;
      if (x < lo || x > hi) protruding.push(i);
    }
  }
  const onRight = protruding.length - onLeft;
  const oneSided = protruding.length === 0 ? 0 : Math.max(onLeft, onRight) / protruding.length;
  // Signed mean: perspective leans the two sides in opposite directions and cancels out; a can
  // that is actually tilted leans both sides the same way.
  const lean = (left.b + right.b) / 2;
  const tilt = Math.abs(lean);
  // A lid or base is centered on the can. A finger over the rim pulls the cap's centroid sideways.
  const offsetOf = (c: typeof top) => (c.pixels.length === 0 || bodyWidth === 0 ? 0 : Math.abs(c.offset / c.pixels.length) / bodyWidth);
  const worst = offsetOf(top) >= offsetOf(bottom) ? top : bottom;
  return {
    bodyWidth,
    protrusion: area === 0 ? 0 : protruding.length / area,
    protruding,
    oneSided,
    tilt,
    lean,
    caps: worst.pixels,
    capOffset: offsetOf(worst),
  };
}

/**
 * Skin tone test in YCbCr (Chai and Ngan's widely used ranges: Cb 77-127, Cr 133-173),
 * on interleaved RGB at the mask's resolution.
 */
export function isSkin(r: number, g: number, b: number): boolean {
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  return cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173;
}

/** Share of the given pixels that are skin-colored. */
export function skinShare(rgb: Uint8Array, pixels: number[]): number {
  if (pixels.length === 0) return 0;
  let skin = 0;
  for (const i of pixels) if (isSkin(rgb[i * 3]!, rgb[i * 3 + 1]!, rgb[i * 3 + 2]!)) skin++;
  return skin / pixels.length;
}
