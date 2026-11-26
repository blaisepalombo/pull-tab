import { describe, expect, it } from 'vitest';
import { CARD_TEMPLATE, place } from '../src/images/framing';
import { evaluate, GATE, type GateInput } from '../src/images/gate';
import { components, laplacianVariance, type Gray } from '../src/images/mask';

/** A width × height mask with filled rectangles. */
function mask(width: number, height: number, rects: [number, number, number, number][]): Gray {
  const data = new Uint8Array(width * height);
  for (const [x, y, w, h] of rects) {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) data[yy * width + xx] = 255;
  }
  return { width, height, data };
}

/** A gate input for an upright can in a 100 × 100 mask of a 1000 × 1000 photo. */
function canInput(overrides: Partial<GateInput> = {}, rects: [number, number, number, number][] = [[35, 10, 30, 70]]): GateInput {
  return { width: 1000, height: 1000, maskWidth: 100, maskHeight: 100, components: components(mask(100, 100, rects)), sharpness: 300, ...overrides };
}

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
    expect(evaluate(canInput({}, [[35, 0, 30, 70]])).reasons).toEqual(['cropped']);
    expect(evaluate(canInput({}, [[70, 10, 30, 70]])).reasons).toEqual(['cropped']);
  });

  it('rejects a can lying down or a wide pack', () => {
    expect(evaluate(canInput({}, [[10, 40, 70, 30]])).reasons).toContain('not_upright');
  });

  it('rejects an outline that does not fill its box (tilted or held)', () => {
    // An L shape: a can plus a hand along the bottom.
    expect(evaluate(canInput({}, [[35, 10, 30, 70], [35, 60, 60, 20]])).reasons).toContain('irregular_shape');
  });

  it('rejects two products side by side', () => {
    expect(evaluate(canInput({}, [[10, 10, 25, 70], [60, 10, 25, 70]])).reasons).toContain('several_products');
  });

  it('ignores a small second blob such as a reflection', () => {
    expect(evaluate(canInput({}, [[35, 10, 30, 70], [80, 50, 4, 4]])).pass).toBe(true);
  });

  it('rejects a close-up that fills the frame', () => {
    expect(evaluate(canInput({}, [[2, 2, 96, 96]])).reasons).toContain('too_close');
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
