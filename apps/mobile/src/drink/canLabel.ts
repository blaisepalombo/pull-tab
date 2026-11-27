import { layoutMark, markWidth, type LabelBox, type MarkLayout } from './canMark';

/**
 * The can's printed label (#28): the fitted brand mark (canMark) with the flavor in small
 * text under it. The flavor follows the same no-clip rules: shrink, then two lines split
 * between words, then cut cleanly with an ellipsis. Pure and deterministic.
 */

/** Flavor text sizes (viewBox units): a step under the mark. */
export const FLAVOR_MAX = 4.6;
export const FLAVOR_MIN = 3.2;
const FLAVOR_TRACKING = 0.06;
const SIDE_PAD = 5;
const LINE_GAP = 1.2;
const CAP_HEIGHT = 0.687;
const SAFETY = 0.94;
const ELLIPSIS = '…';
/** Share of the band the brand gets when a flavor is printed under it. */
const BRAND_SHARE = 0.6;

export interface FlavorLayout {
  lines: { text: string; y: number }[];
  fontSize: number;
  letterSpacing: number;
  /** True when the flavor was cut to fit. */
  truncated: boolean;
}

export interface LabelLayout {
  brand: MarkLayout;
  flavor: FlavorLayout;
}

// The mark's metric includes wider tracking than the flavor uses, so this errs on the safe side.
const width = (text: string, size: number) => markWidth(text, size);
const fits = (lines: string[], size: number, box: LabelBox) =>
  lines.every((l) => width(l, size) <= (box.width - 2 * SIDE_PAD) * SAFETY) && lines.length * size * LINE_GAP <= box.height;

/** Largest size between FLAVOR_MIN and FLAVOR_MAX (0.1 steps) at which the lines fit, or 0. */
function fitSize(lines: string[], box: LabelBox): number {
  for (let size = FLAVOR_MAX; size >= FLAVOR_MIN - 1e-9; size = Math.round((size - 0.1) * 10) / 10) {
    if (fits(lines, size, box)) return size;
  }
  return 0;
}

function bestSplit(words: string[], box: LabelBox): { lines: string[]; size: number } | null {
  let best: { lines: string[]; size: number } | null = null;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const size = fitSize(lines, box);
    if (size > (best?.size ?? 0)) best = { lines, size };
  }
  return best;
}

/** Drops whole words (then letters, for a single long word) and adds an ellipsis until it fits. */
function cutLine(text: string, size: number, box: LabelBox): string {
  if (fits([text], size, box)) return text;
  const words = text.split(' ');
  while (words.length > 1) {
    words.pop();
    const candidate = `${words.join(' ')}${ELLIPSIS}`;
    if (fits([candidate], size, box)) return candidate;
  }
  // Cut by code point, so an emoji or other surrogate pair is never split in half.
  let chars = [...(words[0] ?? '')];
  while (chars.length > 1 && !fits([`${chars.join('')}${ELLIPSIS}`], size, box)) chars = chars.slice(0, -1);
  return `${chars.join('')}${ELLIPSIS}`;
}

function placeFlavor(lines: string[], size: number, box: LabelBox, truncated: boolean): FlavorLayout {
  const step = size * LINE_GAP;
  const first = box.centerY - ((lines.length - 1) * step) / 2;
  return {
    lines: lines.map((text, i) => ({ text, y: Math.round((first + i * step + (CAP_HEIGHT * size) / 2) * 100) / 100 })),
    fontSize: size,
    letterSpacing: Math.round(size * FLAVOR_TRACKING * 100) / 100,
    truncated,
  };
}

const flavorCache = new Map<string, FlavorLayout>();

/** Cached by box and text: there are only a few boxes (shapes × band positions). */
export function layoutFlavor(flavor: string, box: LabelBox): FlavorLayout {
  const key = `${box.centerX},${box.centerY},${box.width},${box.height}|${flavor}`;
  const hit = flavorCache.get(key);
  if (hit) return hit;
  const result = computeFlavor(flavor, box);
  flavorCache.set(key, result);
  return result;
}

function computeFlavor(flavor: string, box: LabelBox): FlavorLayout {
  const text = flavor.toUpperCase().replace(/\s+/g, ' ').trim();
  if (!text) return { lines: [], fontSize: FLAVOR_MIN, letterSpacing: 0, truncated: false };
  const one = fitSize([text], box);
  if (one === FLAVOR_MAX) return placeFlavor([text], one, box, false);
  const split = bestSplit(text.split(' '), box);
  if (split && split.size > one) return placeFlavor(split.lines, split.size, box, false);
  if (one > 0) return placeFlavor([text], one, box, false);
  // Doesn't fit even at the minimum: two lines at the minimum, the second one cut.
  const twoFit = fitSize(['X', 'X'], box) > 0;
  if (!twoFit) return placeFlavor([cutLine(text, FLAVOR_MIN, box)], FLAVOR_MIN, box, true);
  const words = text.split(' ');
  let firstLine = words[0] ?? '';
  let i = 1;
  while (i < words.length && fits([`${firstLine} ${words[i]}`], FLAVOR_MIN, box)) firstLine = `${firstLine} ${words[i++]}`;
  firstLine = cutLine(firstLine, FLAVOR_MIN, box);
  const rest = words.slice(i).join(' ');
  if (!rest || firstLine.endsWith(ELLIPSIS)) return placeFlavor([firstLine], FLAVOR_MIN, box, true);
  return placeFlavor([firstLine, cutLine(rest, FLAVOR_MIN, box)], FLAVOR_MIN, box, true);
}

/** Brand in the upper part of the band, flavor under it. Without a flavor the brand takes the whole band. */
export function layoutLabel(brand: string, flavor: string, band: LabelBox): LabelLayout {
  // Whichever text exists gets the whole band.
  if (!flavor.trim()) return { brand: layoutMark(brand, band), flavor: layoutFlavor('', band) };
  if (!brand.trim()) return { brand: layoutMark('', band), flavor: layoutFlavor(flavor, band) };
  const top = band.centerY - band.height / 2;
  const brandBox: LabelBox = { ...band, height: band.height * BRAND_SHARE, centerY: top + (band.height * BRAND_SHARE) / 2 };
  const flavorHeight = band.height - brandBox.height;
  const flavorBox: LabelBox = { ...band, height: flavorHeight, centerY: top + brandBox.height + flavorHeight / 2 };
  return { brand: layoutMark(brand, brandBox), flavor: layoutFlavor(flavor, flavorBox) };
}

/** For tests: every flavor line fits its box with no clipping. */
export function flavorFits(layout: FlavorLayout, box: LabelBox): boolean {
  if (layout.lines.length === 0) return true;
  const top = Math.min(...layout.lines.map((l) => l.y - CAP_HEIGHT * layout.fontSize));
  const bottom = Math.max(...layout.lines.map((l) => l.y));
  const boxTop = box.centerY - box.height / 2;
  return fits(layout.lines.map((l) => l.text), layout.fontSize, box) && top >= boxTop - 0.01 && bottom <= boxTop + box.height + 0.01;
}
