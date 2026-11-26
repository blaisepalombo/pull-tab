import { describe, expect, it } from 'vitest';
import { CARD_TEMPLATE, place } from '../src/images/framing';
import { evaluate, GATE, type GateInput } from '../src/images/gate';
import { components, edgeContact, laplacianVariance, mainComponentMask, type Gray } from '../src/images/mask';
import { isSkin, outline, skinShare } from '../src/images/outline';

type Rect = [number, number, number, number];

/**
 * A 30 × 70 can with its top-left at (x, y): a straight body plus narrower rim and base caps,
 * so it fills about 0.94 of its box like a real can mask (a box or carton fills ~1).
 */
function can(x: number, y: number): Rect[] {
  return [[x, y + 6, 30, 58], [x + 5, y, 20, 6], [x + 5, y + 64, 20, 6]];
}

/** A width × height mask with filled rectangles. */
function mask(width: number, height: number, rects: [number, number, number, number][]): Gray {
  const data = new Uint8Array(width * height);
  for (const [x, y, w, h] of rects) {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) data[yy * width + xx] = 255;
  }
  return { width, height, data };
}

/** A gate input for an upright can in a 100 × 100 mask of a 1000 × 1000 photo. */
function canInput(overrides: Partial<GateInput> = {}, rects: Rect[] = can(35, 10)): GateInput {
  const m = mask(100, 100, rects);
  const parts = components(m);
  const shape = parts[0] ? outline(m, parts[0].box) : { bodyWidth: 0, protrusion: 0, oneSided: 0, tilt: 0, capOffset: 0 };
  return {
    width: 1000,
    height: 1000,
    maskWidth: 100,
    maskHeight: 100,
    components: parts,
    sharpness: 300,
    edges: edgeContact(m),
    protrusion: shape.protrusion,
    protrusionSkin: 0,
    protrusionOneSided: shape.oneSided,
    tilt: shape.tilt,
    capSkin: 0,
    capOffset: shape.capOffset,
    packCount: 1,
    bodyWidth: shape.bodyWidth,
    textDensity: 0.05,
    saturation: 0.5,
    lumaRange: 180,
    notACan: false,
    ...overrides,
  };
}

/** A can with rounded corners (rims), so its fill is below a box's. */
const roundedCan = can(35, 10);

describe('mask helpers', () => {
  it('finds components largest first with their boxes', () => {
    const c = components(mask(20, 10, [[1, 1, 3, 3], [10, 2, 5, 6]]));
    expect(c).toEqual([
      { area: 30, box: { x: 10, y: 2, w: 5, h: 6 } },
      { area: 9, box: { x: 1, y: 1, w: 3, h: 3 } },
    ]);
  });

  it('treats diagonal neighbors as separate components', () => {
    expect(components(mask(4, 4, [[0, 0, 1, 1], [1, 1, 1, 1]]))).toHaveLength(2);
  });

  it('scores a sharp checkerboard above a flat image', () => {
    const flat: Gray = { width: 10, height: 10, data: new Uint8Array(100).fill(128) };
    const checker: Gray = { width: 10, height: 10, data: Uint8Array.from({ length: 100 }, (_, i) => ((i % 10) + Math.floor(i / 10)) % 2 ? 255 : 0) };
    expect(laplacianVariance(flat)).toBe(0);
    expect(laplacianVariance(checker)).toBeGreaterThan(10_000);
    expect(laplacianVariance(checker, { x: 2, y: 2, w: 4, h: 4 })).toBeGreaterThan(10_000);
  });
});

describe('quality gate', () => {
  it('passes a sharp, upright, uncropped single can', () => {
    const r = evaluate(canInput());
    expect(r).toMatchObject({ pass: true, reasons: [] });
    expect(r.subject).toEqual({ x: 350, y: 100, w: 300, h: 700 });
    expect(r.quality).toBeGreaterThan(0.7);
  });

  it('rejects a small photo', () => {
    expect(evaluate(canInput({ width: 300, height: 300 })).reasons).toContain('too_small');
  });

  it('rejects a can that is small in the frame', () => {
    expect(evaluate(canInput({ width: 500, height: 500 })).reasons).toEqual(['subject_too_small']);
  });

  it('rejects a blurry photo', () => {
    expect(evaluate(canInput({ sharpness: GATE.minSharpness - 1 })).reasons).toEqual(['blurry']);
  });

  it('rejects an empty mask and a near-empty one', () => {
    expect(evaluate(canInput({ components: [] })).reasons).toEqual(['no_subject']);
    expect(evaluate(canInput({}, [[50, 40, 2, 5]])).reasons).toContain('no_subject');
  });

  it('rejects a can cut off by the frame', () => {
    expect(evaluate(canInput({}, [[35, 0, 30, 64], [40, 64, 20, 6]])).reasons).toContain('cropped'); // body runs into the top edge
    expect(evaluate(canInput({}, can(70, 10))).reasons).toEqual(['cropped']);
  });

  it('passes a can that comes close to the edge without touching it', () => {
    expect(evaluate(canInput({}, can(35, 3))).pass).toBe(true);
  });

  it('measures edge contact as the share of each border strip covered', () => {
    const e = edgeContact(mask(100, 100, [[35, 0, 30, 70], [0, 40, 10, 10]]));
    expect(e).toEqual({ top: 0.3, bottom: 0, left: 0.1, right: 0 });
  });

  it('allows a clip of only the rim at the top or bottom, not of the body', () => {
    // Top cap touches the frame: the 20 px rim is narrower than the 30 px body.
    const rim = evaluate(canInput({}, can(35, 0)));
    expect(rim.metrics!.rimClip).toBeCloseTo(20 / 30, 2);
    expect(rim.reasons).not.toContain('cropped');
    // The body itself runs into the bottom edge: cut off.
    expect(evaluate(canInput({}, [[35, 30, 30, 70], [40, 26, 20, 4]])).reasons).toContain('cropped');
    // Clipped at both ends, or at a side: cut off.
    expect(evaluate(canInput({}, [[40, 0, 20, 4], [35, 4, 30, 92], [40, 96, 20, 4]])).reasons).toContain('cropped');
    expect(evaluate(canInput({}, can(70, 10))).reasons).toContain('cropped');
  });

  it('rejects the back of a can, a washed-out photo and a product that is not a can', () => {
    expect(evaluate(canInput({ textDensity: 0.2, saturation: 0.1 }, roundedCan)).reasons).toEqual(['back_label']);
    expect(evaluate(canInput({ textDensity: 0.2, saturation: 0.6 }, roundedCan)).pass).toBe(true); // busy but colorful front
    expect(evaluate(canInput({ lumaRange: 60 }, roundedCan)).reasons).toEqual(['washed_out']);
    expect(evaluate(canInput({ notACan: true }, roundedCan)).reasons).toEqual(['not_a_can']);
  });

  it('rejects a can lying down or a wide pack', () => {
    expect(evaluate(canInput({}, [[10, 40, 70, 30]])).reasons).toContain('not_upright');
  });

  it('rejects an outline that does not fill its box (tilted or held)', () => {
    // An L shape: a can plus a hand along the bottom.
    expect(evaluate(canInput({}, [...can(35, 10), [35, 60, 60, 20]])).reasons).toContain('irregular_shape');
  });

  it('rejects two products side by side', () => {
    expect(evaluate(canInput({}, [[10, 10, 25, 70], [60, 10, 25, 70]])).reasons).toContain('several_products');
  });

  it('ignores a small second blob such as a reflection', () => {
    expect(evaluate(canInput({}, [...can(35, 10), [80, 50, 4, 4]])).pass).toBe(true);
  });

  it('rejects packaging: a multipack barcode, or a box-shaped cutout', () => {
    expect(evaluate(canInput({ packCount: 6 }, roundedCan)).reasons).toEqual(['packaging']);
    // A tall carton: a perfect rectangle, unlike a can with rounded rims.
    expect(evaluate(canInput({}, [[35, 10, 30, 70]])).reasons).toEqual(['packaging']);
    expect(evaluate(canInput({}, roundedCan)).pass).toBe(true);
  });

  it('rejects a hand in the cutout and calls other protrusions irregular', () => {
    // Fingers along the lower left of the can.
    const held: Rect[] = [...roundedCan, [27, 55, 9, 20]];
    expect(evaluate(canInput({ protrusionSkin: 0.8 }, held)).reasons).toEqual(['hand_in_frame']);
    expect(evaluate(canInput({ protrusionSkin: 0 }, held)).reasons).toEqual(['irregular_shape']);
  });

  it('catches a single fingertip at the side of the can', () => {
    const fingertip: Rect[] = [...roundedCan, [65, 40, 5, 3]];
    const r = evaluate(canInput({ protrusionSkin: 1 }, fingertip));
    expect(r.metrics!.protrusionOneSided).toBe(1);
    expect(r.reasons).toEqual(['hand_in_frame']);
  });

  it('does not mistake a bottle curving out on both sides for a hand', () => {
    // A shot bottle: wider lower body on both sides, warm label colors.
    const bottle: Rect[] = [...roundedCan, [30, 50, 5, 6], [65, 50, 5, 6]];
    const r = evaluate(canInput({ protrusionSkin: 0.8 }, bottle));
    expect(r.metrics!.protrusionOneSided).toBe(0.5);
    expect(r.reasons).not.toContain('hand_in_frame');
  });

  it('rejects a can photographed at an angle', () => {
    // A parallelogram: each row shifts right by 1 px per 4 rows (slope 0.25), both sides alike.
    const tilted: Rect[] = Array.from({ length: 70 }, (_, i) => [20 + Math.floor(i / 4), 10 + i, 30, 1] as Rect);
    const r = evaluate(canInput({}, tilted));
    expect(r.metrics!.tilt).toBeGreaterThan(0.2);
    expect(r.reasons).toContain('not_upright');
    expect(evaluate(canInput({}, roundedCan)).metrics!.tilt).toBe(0);
    // Perspective: the sides lean in opposite directions (a trapezoid), which is not tilt.
    const trapezoid: Rect[] = Array.from({ length: 70 }, (_, i) => [35 - Math.floor(i / 10), 10 + i, 30 + 2 * Math.floor(i / 10), 1] as Rect);
    expect(evaluate(canInput({}, trapezoid)).metrics!.tilt).toBeLessThan(0.01);
  });

  it('catches skin above the rim or below the base', () => {
    // A fingertip resting on one side of the lid pulls the top cap off-center.
    const fingerOnLid: Rect[] = [...roundedCan, [56, 6, 6, 4]];
    const r = evaluate(canInput({ capSkin: 0.4 }, fingerOnLid));
    expect(r.metrics!.capOffset).toBeGreaterThan(0.08);
    expect(r.reasons).toContain('hand_in_frame');
    // A centered lid under warm light reads as skin but isn't a finger.
    expect(evaluate(canInput({ capSkin: 0.6 }, roundedCan)).pass).toBe(true);
  });

  it('reports the measurements behind the verdict', () => {
    const r = evaluate(canInput({}, roundedCan));
    expect(r.metrics).toMatchObject({ packCount: 1, edgeContact: 0, secondProduct: 0, protrusion: 0 });
    expect(r.metrics!.fill).toBeGreaterThan(0.97 - 0.1);
  });

  it('rejects a close-up that fills the frame', () => {
    expect(evaluate(canInput({}, [[2, 2, 96, 96]])).reasons).toContain('too_close');
  });
});

describe('outline and skin', () => {
  it('measures the share of the cutout outside the can body', () => {
    const can = outline(mask(100, 100, [[40, 10, 20, 80]]), { x: 40, y: 10, w: 20, h: 80 });
    expect(can.bodyWidth).toBe(20);
    expect(can.protrusion).toBe(0);
    const m = mask(100, 100, [[40, 10, 20, 80], [25, 70, 15, 10]]);
    const held = outline(m, { x: 25, y: 10, w: 35, h: 80 });
    expect(held.protrusion).toBeGreaterThan(0.05);
    expect(held.protruding.every((i) => i % 100 < 40)).toBe(true);
  });

  it('tells skin tones from can colors', () => {
    expect(isSkin(224, 172, 140)).toBe(true); // light skin
    expect(isSkin(141, 85, 36)).toBe(true); // darker skin
    expect(isSkin(30, 60, 200)).toBe(false); // blue can
    expect(isSkin(240, 240, 240)).toBe(false); // silver can
    expect(isSkin(40, 180, 60)).toBe(false); // green can
    const rgb = new Uint8Array([224, 172, 140, 30, 60, 200]);
    expect(skinShare(rgb, [0, 1])).toBe(0.5);
    expect(skinShare(rgb, [])).toBe(0);
  });
});

describe('main component mask', () => {
  it('keeps only the largest component, with its soft edge', () => {
    const m = mask(20, 10, [[1, 1, 3, 3], [10, 2, 5, 6]]);
    m.data[2 * 20 + 9] = 60; // soft edge touching the big component
    m.data[0] = 60; // soft pixel away from it
    const main = mainComponentMask(m);
    expect(components(main).map((c) => c.area)).toEqual([30]);
    expect(main.data[2 * 20 + 9]).toBe(60);
    expect(main.data[0]).toBe(0);
  });

  it('measures edge contact on the can only, not a background object', () => {
    const m = mask(100, 100, [...roundedCan, [0, 85, 20, 15]]);
    expect(edgeContact(m).bottom).toBeGreaterThan(0);
    expect(edgeContact(mainComponentMask(m))).toEqual({ top: 0, bottom: 0, left: 0, right: 0 });
  });
});

describe('framing', () => {
  it('puts every can at the same height on the same baseline, centered', () => {
    for (const subject of [{ x: 100, y: 50, w: 300, h: 700 }, { x: 0, y: 0, w: 150, h: 420 }]) {
      const p = place(subject, 1000, 1000);
      expect(p.outHeight).toBe(CARD_TEMPLATE.canHeight);
      expect(p.top + p.outHeight).toBe(CARD_TEMPLATE.height - CARD_TEMPLATE.bottomMargin);
      expect(Math.abs(p.left * 2 + p.outWidth - CARD_TEMPLATE.width)).toBeLessThanOrEqual(1);
    }
  });

  it('scales a wide subject down to fit the side margins', () => {
    const p = place({ x: 0, y: 0, w: 600, h: 700 }, 1000, 1000);
    expect(p.outWidth).toBe(CARD_TEMPLATE.width - 2 * CARD_TEMPLATE.sideMargin);
    expect(p.outHeight).toBeLessThan(CARD_TEMPLATE.canHeight);
    expect(p.top + p.outHeight).toBe(CARD_TEMPLATE.height - CARD_TEMPLATE.bottomMargin);
  });

  it('rounds the crop outward and clamps it to the photo', () => {
    const p = place({ x: -2.5, y: 10.4, w: 50.2, h: 990 }, 100, 1000);
    expect(p.crop).toEqual({ x: 0, y: 10, w: 48, h: 990 });
  });

  it('reports the resize factor', () => {
    expect(place({ x: 0, y: 0, w: 100, h: 390 }, 500, 500).scale).toBe(2);
    expect(() => place({ x: 0, y: 0, w: 0, h: 10 }, 10, 10)).toThrow();
  });
});
