import type { Variant } from '@app/shared/types';
import type { LabelBox } from './canMark';

/**
 * The illustrated can's silhouette, by product (#28). Every shape is drawn in the same
 * 64×128 viewBox and is shown centered on its own drawn bounds (centeredViewBox), so cards
 * stay even while a 2 oz shot still looks like a shot and a 16 oz can looks tall.
 */
export type CanShape = 'shot' | 'slim' | 'standard' | 'tall';

/** Upper size bounds (ml) for each shape, from the US formats: 2–4 oz shot, 8.4 oz slim, 12 oz standard. */
const SHOT_MAX_ML = 120;
const SLIM_MAX_ML = 300;
const STANDARD_MAX_ML = 400;

/**
 * The shape for a drink, from its single-can sizes: the smallest known one, because that's
 * the format most people meet first. Multipacks don't count. Unknown size → the 12 oz can.
 */
export function shapeForSizes(sizesMl: readonly (number | null)[]): CanShape {
  const known = sizesMl.filter((s): s is number => s !== null && Number.isFinite(s) && s > 0);
  if (known.length === 0) return 'standard';
  const ml = Math.min(...known);
  if (ml <= SHOT_MAX_ML) return 'shot';
  if (ml <= SLIM_MAX_ML) return 'slim';
  if (ml <= STANDARD_MAX_ML) return 'standard';
  return 'tall';
}

export function shapeForVariants(variants: readonly Pick<Variant, 'sizeMl' | 'packCount'>[]): CanShape {
  const singles = variants.filter((v) => v.packCount === 1);
  // `sizeMl` is nullable since D-30; read it that way even where the type still says number.
  return shapeForSizes((singles.length ? singles : variants).map((v) => v.sizeMl as number | null));
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
  rx: number;
}

export interface ShapeGeometry {
  /** Can lid, or the bottle's cap. */
  lid: Rect;
  /** A bottle neck between cap and body (shots only). */
  neck: Rect | null;
  body: Rect;
  /** Band height on this shape. */
  bandHeight: number;
}

/** Drawing coordinates in the 64×128 viewBox, not layout values. All bodies end at y = 124. */
export const SHAPES: Readonly<Record<CanShape, ShapeGeometry>> = {
  tall: {
    lid: { x: 10, y: 0, width: 44, height: 9, rx: 3 },
    neck: null,
    body: { x: 4, y: 6, width: 56, height: 118, rx: 7 },
    bandHeight: 40,
  },
  standard: {
    lid: { x: 10, y: 18, width: 44, height: 9, rx: 3 },
    neck: null,
    body: { x: 4, y: 24, width: 56, height: 100, rx: 8 },
    bandHeight: 38,
  },
  slim: {
    lid: { x: 15, y: 3, width: 34, height: 8, rx: 3 },
    neck: null,
    body: { x: 11, y: 8, width: 42, height: 116, rx: 6 },
    bandHeight: 38,
  },
  // About 70% of the 12 oz can's width with a small cap, so it reads as a 2 oz shot.
  shot: {
    lid: { x: 24, y: 30, width: 16, height: 8, rx: 2 },
    neck: { x: 26, y: 36, width: 12, height: 10, rx: 2 },
    body: { x: 13, y: 44, width: 38, height: 80, rx: 9 },
    bandHeight: 32,
  },
};

export const BASELINE = 124;

/** Where the band sits on the body. A brand keeps the same position on every can (see canMotif). */
export type BandPosition = 'high' | 'middle' | 'low';
const BAND_CENTER: Record<BandPosition, number> = { high: 0.38, middle: 0.5, low: 0.62 };

export function bandBox(shape: CanShape, position: BandPosition): LabelBox {
  const { body, bandHeight } = SHAPES[shape];
  const centerY = body.y + body.height * BAND_CENTER[position];
  return { centerX: body.x + body.width / 2, centerY, width: body.width, height: bandHeight };
}

const shapeCache = new WeakMap<object, Map<string, CanShape>>();

/** The shape for a drink in a catalog view, cached per view (the view changes after each sync). */
export function canShapeFor(catalog: { variantsFor(drinkId: string): Pick<Variant, 'sizeMl' | 'packCount'>[] }, drinkId: string): CanShape {
  let byDrink = shapeCache.get(catalog);
  if (!byDrink) shapeCache.set(catalog, (byDrink = new Map()));
  let shape = byDrink.get(drinkId);
  if (!shape) byDrink.set(drinkId, (shape = shapeForVariants(catalog.variantsFor(drinkId))));
  return shape;
}

/** Top and bottom of what is actually drawn (lid or cap to base), in viewBox units. */
export function drawnBounds(shape: CanShape): { top: number; bottom: number } {
  const g = SHAPES[shape];
  const parts = [g.lid, g.body, ...(g.neck ? [g.neck] : [])];
  return { top: Math.min(...parts.map((r) => r.y)), bottom: Math.max(...parts.map((r) => r.y + r.height)) };
}

const VIEW_HEIGHT = 128;

/**
 * A 64×128 viewBox shifted so the drawn shape sits on its vertical center: equal space
 * above the lid and below the base. Every shape then centers in its well the same way.
 */
export function centeredViewBox(shape: CanShape): string {
  const { top, bottom } = drawnBounds(shape);
  const offset = Math.round(((top + bottom) / 2 - VIEW_HEIGHT / 2) * 100) / 100;
  return `0 ${offset} 64 ${VIEW_HEIGHT}`;
}
