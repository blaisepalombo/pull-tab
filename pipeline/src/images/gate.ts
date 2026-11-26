/**
 * Quality gate for Open Food Facts front photos (D-10). Simple, explainable checks on the
 * photo and its background-removal mask. Every failed check adds a reason; an image passes
 * only with no reasons. Thresholds are named so the review sheet can show why.
 */
import type { Box, Component, EdgeContact } from './mask';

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
  /**
   * Share of a border strip the mask may cover before the can counts as cut off by the frame.
   * Measured on actual contact, not the box, so a can that only comes close still passes.
   */
  maxEdgeContact: 0.02,
  /**
   * A clip at only the top or only the bottom is allowed when the strip touching the frame is
   * narrower than this share of the can's body width: only the tapered rim or base is cut, not the body.
   */
  maxRimClipWidth: 0.85,
  /** Back of the can: this much fine text edge density... */
  minBackTextDensity: 0.12,
  /** ...with this little color is a nutrition or ingredient panel, not a front label. */
  maxBackSaturation: 0.25,
  /** Luma spread (2nd-98th percentile) below which the photo is washed out or hazy. */
  minLumaRange: 110,
  /** Height ÷ width of an upright can: a 7.5 oz can is ~1.6, a slim can ~3.4. Retail boxes and multipacks are wider. */
  minAspect: 1.5,
  maxAspect: 3.6,
  /** Mask area ÷ box area. An upright can fills its box; a tilted or hand-held one doesn't. */
  minFill: 0.7,
  /** Above this the outline is a near-perfect rectangle: a box or carton, since a can has rounded rims and shoulders. */
  maxFillForCan: 0.97,
  /** A second component this large relative to the main one means more than one product. */
  secondProductRatio: 0.25,
  /** Share of the cutout sticking out past the can's straight sides that counts as something else in frame. */
  maxProtrusion: 0.03,
  /** A fingertip is small: this much protrusion, if mostly skin and on one side, is a hand. */
  minHandProtrusion: 0.0008,
  /** Share of the protrusion on one side for it to count as a hand rather than a curved bottle. */
  minHandOneSided: 0.75,
  /**
   * Lean (dx per dy) above which the can is too tilted to straighten: ~10°. Smaller leans are
   * rotated upright when the card is made (see `process.ts`).
   */
  maxTilt: 0.18,
  /**
   * A finger over the rim or under the base: the cap rows are this skin-colored AND their centroid is
   * this far off the can's center line (a lid is centered; aluminum under warm light can read as skin).
   */
  minCapSkin: 0.3,
  minCapOffset: 0.08,
  /** Share of those protruding pixels that are skin-colored for the protrusion to count as a hand. */
  minHandSkin: 0.3,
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
  | 'several_products'
  | 'packaging'
  | 'hand_in_frame'
  | 'back_label'
  | 'washed_out'
  | 'not_a_can'
  | 'owner_rejected';

export const REASON_TEXT: Record<RejectReason, string> = {
  too_small: `photo under ${GATE.minSidePx} px on its short side`,
  subject_too_small: `can under ${GATE.minSubjectHeightPx} px tall in the photo`,
  blurry: 'too blurry (few sharp edges on the can)',
  no_subject: 'no can found after background removal',
  too_close: 'can fills almost the whole frame (close-up crop)',
  cropped: 'can is cut off by the edge of the photo',
  not_upright: 'not an upright can seen straight on (lying down, tilted, or too wide for a can)',
  irregular_shape: 'outline is not can-shaped (tilted, partly hidden or something beside it)',
  several_products: 'more than one product in the photo',
  packaging: 'shows packaging, not the single drink (multipack barcode, or a box-shaped cutout)',
  hand_in_frame: 'a hand or fingers are part of the cutout',
  back_label: 'shows the back of the can (nutrition or ingredient panel), not the front',
  washed_out: 'washed out or hazy (too little contrast)',
  not_a_can: 'not a can or bottle (a tub, concentrate or jug, from the catalog data)',
  owner_rejected: 'rejected in the owner review (pipeline/image-review.json)',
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
  /** Mask contact with each border (see `edgeContact`). */
  edges: EdgeContact;
  /** Share of the cutout outside the can's straight sides (see `outline`). */
  protrusion: number;
  /** Share of the protruding pixels that are skin-colored (see `skinShare`). */
  protrusionSkin: number;
  /** Share of the protrusion on its larger side (see `outline`). */
  protrusionOneSided: number;
  /** Mean side slope of the can (see `outline`). */
  tilt: number;
  /** Share of the rim or base pixels that are skin-colored. */
  capSkin: number;
  /** Off-center shift of the rim or base (see `outline`). */
  capOffset: number;
  /** Pack count of the barcode the photo belongs to; above 1 is a multipack (D-02). */
  packCount: number;
  /** Can body width in mask px (see `outline`), to judge how wide a top or bottom clip is. */
  bodyWidth: number;
  /** See `appearance`. */
  textDensity: number;
  saturation: number;
  lumaRange: number;
  /** From the catalog: a tub, concentrate or jug (see `notACan`). */
  notACan: boolean;
}

/** The measurements behind the verdict, kept in the manifest and shown on the review sheet. */
export interface GateMetrics {
  coverage: number;
  aspect: number;
  fill: number;
  edgeContact: number;
  secondProduct: number;
  protrusion: number;
  protrusionSkin: number;
  protrusionOneSided: number;
  tilt: number;
  capSkin: number;
  capOffset: number;
  /** Width of a top-or-bottom-only clip as a share of body width; 0 when there is none. */
  rimClip: number;
  textDensity: number;
  saturation: number;
  lumaRange: number;
  sharpness: number;
  subjectHeight: number;
  packCount: number;
}

export interface GateResult {
  pass: boolean;
  reasons: RejectReason[];
  /** 0-1: sharper, larger and more can-shaped subjects score higher. Shown as `quality` (D-10). */
  quality: number;
  /** The main subject's box in original-photo pixels, or null when there is none. */
  subject: Box | null;
  metrics: GateMetrics | null;
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const round = (n: number, places = 3) => Math.round(n * 10 ** places) / 10 ** places;

export function scaleBox(box: Box, sx: number, sy: number): Box {
  return { x: box.x * sx, y: box.y * sy, w: box.w * sx, h: box.h * sy };
}

export function evaluate(input: GateInput): GateResult {
  const reasons: RejectReason[] = [];
  if (Math.min(input.width, input.height) < GATE.minSidePx) reasons.push('too_small');
  if (input.packCount > 1) reasons.push('packaging');
  if (input.notACan) reasons.push('not_a_can');

  const main = input.components[0];
  if (!main) return { pass: false, reasons: [...reasons, 'no_subject'], quality: 0, subject: null, metrics: null };

  const maskArea = input.maskWidth * input.maskHeight;
  const coverage = input.components.reduce((n, c) => n + c.area, 0) / maskArea;
  if (coverage < GATE.minCoverage) reasons.push('no_subject');
  if (coverage > GATE.maxCoverage) reasons.push('too_close');

  const { box } = main;
  const { top, bottom, left, right } = input.edges;
  const edgeContact = Math.max(top, bottom, left, right);
  const over = (v: number) => v > GATE.maxEdgeContact;
  const ends = [top, bottom].filter(over);
  const rimClip = !over(left) && !over(right) && ends.length === 1 && input.bodyWidth > 0 ? (ends[0]! * input.maskWidth) / input.bodyWidth : 0;
  const onlyRimClipped = rimClip > 0 && rimClip < GATE.maxRimClipWidth;
  if (edgeContact > GATE.maxEdgeContact && !onlyRimClipped) reasons.push('cropped');

  const subject = scaleBox(box, input.width / input.maskWidth, input.height / input.maskHeight);
  const aspect = subject.h / subject.w;
  if (aspect < GATE.minAspect || aspect > GATE.maxAspect || input.tilt > GATE.maxTilt) reasons.push('not_upright');

  const fill = main.area / (box.w * box.h);
  if (fill < GATE.minFill) reasons.push('irregular_shape');
  if (fill > GATE.maxFillForCan) reasons.push('packaging');

  const hand =
    input.protrusion > GATE.minHandProtrusion && input.protrusionSkin >= GATE.minHandSkin && input.protrusionOneSided >= GATE.minHandOneSided;
  const fingerOverRim = input.capSkin >= GATE.minCapSkin && input.capOffset >= GATE.minCapOffset;
  if (hand || fingerOverRim) reasons.push('hand_in_frame');
  else if (input.protrusion > GATE.maxProtrusion) reasons.push('irregular_shape');

  const second = input.components[1];
  const secondProduct = second ? second.area / main.area : 0;
  if (secondProduct >= GATE.secondProductRatio) reasons.push('several_products');

  if (subject.h < GATE.minSubjectHeightPx) reasons.push('subject_too_small');
  if (input.sharpness < GATE.minSharpness) reasons.push('blurry');
  if (input.textDensity > GATE.minBackTextDensity && input.saturation < GATE.maxBackSaturation) reasons.push('back_label');
  if (input.lumaRange < GATE.minLumaRange) reasons.push('washed_out');

  const quality =
    0.4 * clamp01(input.sharpness / (GATE.minSharpness * 4)) + 0.3 * clamp01(subject.h / 1200) + 0.3 * clamp01((fill - 0.5) / 0.45);
  const unique = [...new Set(reasons)];
  return {
    pass: unique.length === 0,
    reasons: unique,
    quality: Math.round(quality * 100) / 100,
    subject,
    metrics: {
      coverage: round(coverage),
      aspect: round(aspect, 2),
      fill: round(fill),
      edgeContact: round(edgeContact),
      secondProduct: round(secondProduct),
      protrusion: round(input.protrusion, 4),
      protrusionSkin: round(input.protrusionSkin),
      protrusionOneSided: round(input.protrusionOneSided),
      tilt: round(input.tilt),
      capSkin: round(input.capSkin),
      capOffset: round(input.capOffset),
      rimClip: round(rimClip),
      textDensity: round(input.textDensity),
      saturation: round(input.saturation),
      lumaRange: Math.round(input.lumaRange),
      sharpness: Math.round(input.sharpness),
      subjectHeight: Math.round(subject.h),
      packCount: input.packCount,
    },
  };
}
