/**
 * Quality gate for Open Food Facts front photos (D-10). Simple, explainable checks on the
 * photo and its background-removal mask. Every failed check adds a reason; an image passes
 * only with no reasons. Thresholds are named so the review sheet can show why.
 */
import type { Box, Component } from './mask';

export const GATE = {
  /** Shortest side of the original photo, px. */
  minSidePx: 400,
  /** Subject height in the original, px. Below this the card would have to upscale it a lot. */
  minSubjectHeightPx: 360,
  /** Laplacian variance of the subject, measured on a copy scaled to 512 px on its long side. */
  minSharpness: 60,
  /** Foreground share of the frame: below means nothing was found, above means a close-up crop. */
  minCoverage: 0.03,
  maxCoverage: 0.85,
  /** Subject box within this share of an edge counts as touching it (cut off by the frame). */
  edgeMargin: 0.01,
  /** Height ÷ width of an upright can, from a short wide can (~1.3) to a slim one (~3.4). */
  minAspect: 1.3,
  maxAspect: 3.6,
  /** Mask area ÷ box area. An upright can fills its box; a tilted or hand-held one doesn't. */
  minFill: 0.7,
  /** A second component this large relative to the main one means more than one product. */
  secondProductRatio: 0.25,
} as const;

export type RejectReason =
  | 'too_small'
  | 'subject_too_small'
  | 'blurry'
  | 'no_subject'
  | 'too_close'
  | 'cropped'
  | 'not_upright'
  | 'irregular_shape'
  | 'several_products';

export const REASON_TEXT: Record<RejectReason, string> = {
  too_small: `photo under ${GATE.minSidePx} px on its short side`,
  subject_too_small: `can under ${GATE.minSubjectHeightPx} px tall in the photo`,
  blurry: 'too blurry (few sharp edges on the can)',
  no_subject: 'no can found after background removal',
  too_close: 'can fills almost the whole frame (close-up crop)',
  cropped: 'can is cut off by the edge of the photo',
  not_upright: 'shape is not an upright can (lying down, angled or a pack)',
  irregular_shape: 'outline is not can-shaped (tilted, held in a hand or partly hidden)',
  several_products: 'more than one product in the photo',
};

export interface GateInput {
  /** Original photo size. */
  width: number;
  height: number;
  /** Mask components in mask coordinates, largest first (see `components`). */
  components: Component[];
  /** Mask size; components are scaled from this to the original. */
  maskWidth: number;
  maskHeight: number;
  /** Laplacian variance of the subject on the 512 px copy. */
  sharpness: number;
}

export interface GateResult {
  pass: boolean;
  reasons: RejectReason[];
  /** 0-1: sharper, larger and more can-shaped subjects score higher. Shown as `quality` (D-10). */
  quality: number;
  /** The main subject's box in original-photo pixels, or null when there is none. */
  subject: Box | null;
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export function scaleBox(box: Box, sx: number, sy: number): Box {
  return { x: box.x * sx, y: box.y * sy, w: box.w * sx, h: box.h * sy };
}

export function evaluate(input: GateInput): GateResult {
  const reasons: RejectReason[] = [];
  if (Math.min(input.width, input.height) < GATE.minSidePx) reasons.push('too_small');

  const main = input.components[0];
  if (!main) return { pass: false, reasons: [...reasons, 'no_subject'], quality: 0, subject: null };

  const maskArea = input.maskWidth * input.maskHeight;
  const coverage = input.components.reduce((n, c) => n + c.area, 0) / maskArea;
  if (coverage < GATE.minCoverage) reasons.push('no_subject');
  if (coverage > GATE.maxCoverage) reasons.push('too_close');

  const { box } = main;
  const mx = GATE.edgeMargin * input.maskWidth;
  const my = GATE.edgeMargin * input.maskHeight;
  const touches = box.x <= mx || box.y <= my || box.x + box.w >= input.maskWidth - mx || box.y + box.h >= input.maskHeight - my;
  if (touches) reasons.push('cropped');

  const subject = scaleBox(box, input.width / input.maskWidth, input.height / input.maskHeight);
  const aspect = subject.h / subject.w;
  if (aspect < GATE.minAspect || aspect > GATE.maxAspect) reasons.push('not_upright');

  const fill = main.area / (box.w * box.h);
  if (fill < GATE.minFill) reasons.push('irregular_shape');

  const second = input.components[1];
  if (second && second.area >= GATE.secondProductRatio * main.area) reasons.push('several_products');

  if (subject.h < GATE.minSubjectHeightPx) reasons.push('subject_too_small');
  if (input.sharpness < GATE.minSharpness) reasons.push('blurry');

  const quality =
    0.4 * clamp01(input.sharpness / (GATE.minSharpness * 4)) + 0.3 * clamp01(subject.h / 1200) + 0.3 * clamp01((fill - 0.5) / 0.45);
  const unique = [...new Set(reasons)];
  return { pass: unique.length === 0, reasons: unique, quality: Math.round(quality * 100) / 100, subject };
}
