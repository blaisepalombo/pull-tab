import { archivoSemiBold, textWidth } from '../theme/fontMetrics';

/**
 * Fits the brand mark to the can's band (D-10), in the 64×128 viewBox units. Pure and
 * deterministic, so every can draws the same everywhere and nothing is ever clipped:
 * 1. one line, shrunk to fit the band, down to MIN_SIZE;
 * 2. else two lines split between words, if that keeps a larger size;
 * 3. else a short mark (a curated short name, or initials) on one line.
 */

/** A rectangle text is fitted into (viewBox units). */
export interface LabelBox {
  centerX: number;
  centerY: number;
  width: number;
  height: number;
}

/** The standard can's band, the default box. */
export const BAND: LabelBox = { centerX: 32, centerY: 66, width: 56, height: 40 };
/** Clear space at each end of the box. */
const SIDE_PAD = 5;
/** Clear space above and below, inside the box. */
const V_PAD = 3;
const availableWidth = (box: LabelBox) => box.width - 2 * SIDE_PAD;
/** The approved mockup's mark size, and the smallest that still reads as letters. */
export const MAX_SIZE = 8;
export const MIN_SIZE = 5;
/**
 * A single long word has no good short form (initials would be one letter), so it may go a
 * little smaller before it's cut. Cutting is the last resort.
 */
export const MIN_SIZE_ONE_WORD = 4.2;
/** Tracking as a share of the size (the mockup: 1 unit at size 8). */
const TRACKING = 1 / 8;
/** Cap height of Archivo, as a share of the size, for vertical centering. */
const CAP_HEIGHT = 0.687;
const LINE_GAP = 1.2;
/** Widths are measured from the font, but antialiasing and kerning vary a little. */
const SAFETY = 0.94;

/** Short names for real brands whose initials would be unclear. Keys are uppercase. */
const CURATED: Readonly<Record<string, string>> = {
  '365 WHOLE FOODS MARKET': '365 WFM',
};

export interface MarkLine {
  text: string;
  /** Baseline, viewBox units. */
  y: number;
}

export interface MarkLayout {
  lines: MarkLine[];
  fontSize: number;
  letterSpacing: number;
  /** True when the brand didn't fit and a short form is shown. */
  shortened: boolean;
}

/** Width of `text` at `size`, including tracking between letters. */
export function markWidth(text: string, size: number): number {
  // Unknown characters count as wide as "W", so they can't overflow.
  return textWidth(archivoSemiBold, text, size, size * TRACKING);
}

/** Largest size (≤ MAX_SIZE) at which every line fits the band, or 0 if none reaches MIN_SIZE. */
function fitSize(lines: string[], min = MIN_SIZE, box: LabelBox = BAND): number {
  const widest = Math.max(...lines.map((l) => markWidth(l, 1)));
  const size = Math.floor(Math.min(MAX_SIZE, (availableWidth(box) * SAFETY) / widest) * 10) / 10;
  const tallEnough = lines.length * size * LINE_GAP <= box.height - 2 * V_PAD;
  return size >= min && tallEnough ? size : 0;
}

/** The best two-line split between words: the one whose wider line is narrowest. */
function twoLines(words: string[]): string[] | null {
  if (words.length < 2) return null;
  let best: string[] | null = null;
  let bestWidth = Infinity;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const w = Math.max(...lines.map((l) => markWidth(l, 1)));
    if (w < bestWidth) [best, bestWidth] = [lines, w];
  }
  return best;
}

/**
 * The short mark: a curated name, else a leading number kept whole plus initials
 * ("365 Whole Foods Market" → "365 WFM"), else initials ("Liquid Management Partners" → "LMP").
 * A single long word keeps as many leading letters as fit.
 */
export function shortMark(brand: string, box: LabelBox = BAND): string {
  return cutToFit(shortForm(brand, box), box);
}

function shortForm(brand: string, box: LabelBox): string {
  const upper = normalize(brand);
  const curated = CURATED[upper];
  if (curated) return curated;
  const words = upper.split(' ').filter(Boolean);
  if (words.length > 1) {
    const [first, ...rest] = words;
    const initials = (ws: string[]) => ws.map((w) => [...w].find((c) => /[\p{L}\p{N}]/u.test(c)) ?? '').join('');
    if (first && /^\d+$/.test(first)) return `${first} ${initials(rest)}`;
    // Two initials say little; the first word is more recognizable when it fits.
    if (words.length < 3 && first && fitSize([first], MIN_SIZE, box) > 0) return first;
    return initials(words);
  }
  return words[0] ?? '';
}

/** Last resort: drop trailing letters until it fits, so even a pathological name never clips. */
function cutToFit(mark: string, box: LabelBox): string {
  let cut = mark;
  while (cut.length > 1 && fitSize([cut], MIN_SIZE_ONE_WORD, box) === 0) cut = cut.slice(0, -1).trimEnd();
  return cut;
}

function normalize(brand: string): string {
  return brand.toUpperCase().replace(/\s+/g, ' ').trim();
}

function place(lines: string[], size: number, shortened: boolean, box: LabelBox): MarkLayout {
  const step = size * LINE_GAP;
  const firstCenter = box.centerY - ((lines.length - 1) * step) / 2;
  return {
    lines: lines.map((text, i) => ({ text, y: round(firstCenter + i * step + (CAP_HEIGHT * size) / 2) })),
    fontSize: size,
    letterSpacing: round(size * TRACKING),
    shortened,
  };
}

const round = (n: number) => Math.round(n * 100) / 100;

const cache = new Map<string, MarkLayout>();

export function layoutMark(brand: string, box: LabelBox = BAND): MarkLayout {
  // Case is kept in the key: camelCase humps decide where a mark may split.
  const key = `${box.centerX},${box.centerY},${box.width},${box.height}|${brand.trim().replace(/\s+/g, ' ')}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const result = compute(brand, box);
  cache.set(key, result);
  return result;
}

/** Word breaks for line splitting: spaces, plus camelCase humps ("CheongKwanJang"). */
function wordsOf(brand: string): string[] {
  return brand
    .trim()
    .split(/\s+/)
    .flatMap((w) => w.split(/(?<=\p{Ll})(?=\p{Lu})/u))
    .map((w) => w.toUpperCase())
    .filter(Boolean);
}

function compute(brand: string, box: LabelBox): MarkLayout {
  const text = normalize(brand);
  if (!text) return place([], MIN_SIZE, false, box);
  const one = fitSize([text], MIN_SIZE, box);
  // One line at full size is the mockup; take it whenever it fits.
  if (one === MAX_SIZE) return place([text], one, false, box);
  const split = twoLines(wordsOf(brand));
  const two = split ? fitSize(split, MIN_SIZE, box) : 0;
  // Two lines only when they read clearly larger than one shrunk line.
  if (split && two > 0 && two >= one * 1.15) return place(split, two, false, box);
  if (one > 0) return place([text], one, false, box);
  if (split && two > 0) return place(split, two, false, box);
  if (!split) {
    const small = fitSize([text], MIN_SIZE_ONE_WORD, box);
    if (small > 0) return place([text], small, false, box);
  }
  const short = shortMark(text, box);
  return place([short], fitSize([short], MIN_SIZE_ONE_WORD, box) || MIN_SIZE_ONE_WORD, true, box);
}

/** For tests: whether a layout fits inside the band with no clipping. */
export function fitsBand(layout: MarkLayout, box: LabelBox = BAND): boolean {
  const widthOk = layout.lines.every((l) => markWidth(l.text, layout.fontSize) <= availableWidth(box));
  const top = Math.min(...layout.lines.map((l) => l.y - CAP_HEIGHT * layout.fontSize));
  const bottom = Math.max(...layout.lines.map((l) => l.y));
  const bandTop = box.centerY - box.height / 2;
  return widthOk && (layout.lines.length === 0 || (top >= bandTop && bottom <= bandTop + box.height));
}
