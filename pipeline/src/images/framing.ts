/**
 * Card template framing: every processed can lands on the same transparent canvas at the
 * same height, centered horizontally and standing on the same baseline, so cards line up
 * in the Collection grid (D-10).
 */
import type { Box } from './mask';

export interface Template {
  width: number;
  height: number;
  /** Can height on the canvas, px. */
  canHeight: number;
  /** Space below the can, px: every can stands on this line. */
  bottomMargin: number;
  /** Minimum space at the left and right, px. A very wide subject is scaled down to respect it. */
  sideMargin: number;
}

/** 2:3 card canvas, enough for a 3x phone tile. */
export const CARD_TEMPLATE: Template = { width: 600, height: 900, canHeight: 780, bottomMargin: 60, sideMargin: 40 };

export interface Placement {
  /** Region of the source photo to take: the subject box rounded outward to whole pixels. */
  crop: Box;
  /** Size the crop is resized to. */
  outWidth: number;
  outHeight: number;
  /** Where the resized crop goes on the canvas. */
  left: number;
  top: number;
  /** Resize factor from source to canvas. Above 1 means upscaling. */
  scale: number;
}

/**
 * Places `subject` (a box in a `sourceWidth` × `sourceHeight` photo) on the template.
 * The crop is clamped to the photo; the result always fits inside the canvas margins.
 */
export function place(subject: Box, sourceWidth: number, sourceHeight: number, t: Template = CARD_TEMPLATE): Placement {
  if (subject.w <= 0 || subject.h <= 0) throw new Error('Subject box is empty');
  const x0 = Math.max(0, Math.floor(subject.x));
  const y0 = Math.max(0, Math.floor(subject.y));
  const x1 = Math.min(sourceWidth, Math.ceil(subject.x + subject.w));
  const y1 = Math.min(sourceHeight, Math.ceil(subject.y + subject.h));
  const crop = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };

  const byHeight = t.canHeight / crop.h;
  const byWidth = (t.width - 2 * t.sideMargin) / crop.w;
  const scale = Math.min(byHeight, byWidth);
  const outWidth = Math.max(1, Math.round(crop.w * scale));
  const outHeight = Math.max(1, Math.round(crop.h * scale));
  return {
    crop,
    outWidth,
    outHeight,
    left: Math.round((t.width - outWidth) / 2),
    top: t.height - t.bottomMargin - outHeight,
    scale,
  };
}
