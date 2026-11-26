import { describe, expect, it } from 'vitest';
import { appearance, MAX_CAN_ML, notACan } from '../src/images/appearance';
import type { Gray } from '../src/images/mask';

const SIZE = 40;
const fullMask: Gray = { width: SIZE, height: SIZE, data: new Uint8Array(SIZE * SIZE).fill(255) };

function rgbImage(pixel: (x: number, y: number) => [number, number, number]): Uint8Array {
  const out = new Uint8Array(SIZE * SIZE * 3);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) out.set(pixel(x, y), (y * SIZE + x) * 3);
  return out;
}

describe('appearance', () => {
  it('scores a white panel of fine black text as dense, colorless text', () => {
    const panel = appearance(rgbImage((x, y) => (y % 3 === 0 && x % 2 === 0 ? [20, 20, 20] : [245, 245, 245])), fullMask);
    expect(panel.textDensity).toBeGreaterThan(0.3);
    expect(panel.saturation).toBeLessThan(0.05);
    expect(panel.lumaRange).toBeGreaterThan(200);
  });

  it('scores a flat colorful label as low text, high color', () => {
    const label = appearance(rgbImage((x) => (x < SIZE / 2 ? [200, 30, 30] : [30, 30, 200])), fullMask);
    expect(label.textDensity).toBeLessThan(0.05);
    expect(label.saturation).toBeGreaterThan(0.8);
  });

  it('measures a washed-out photo as a narrow brightness range', () => {
    const hazy = appearance(rgbImage((x) => [200 + (x % 20), 200 + (x % 20), 205 + (x % 20)]), fullMask);
    expect(hazy.lumaRange).toBeLessThan(30);
  });

  it('only measures can pixels', () => {
    const empty: Gray = { width: SIZE, height: SIZE, data: new Uint8Array(SIZE * SIZE) };
    expect(appearance(rgbImage(() => [0, 0, 0]), empty)).toEqual({ textDensity: 0, saturation: 0, lumaRange: 0 });
  });
});

describe('notACan', () => {
  it('flags tubs, concentrates and jugs from catalog data', () => {
    expect(notACan('Refreshers concentrate', [946])).toBe(true);
    expect(notACan('Blue Raspberry Powder', [null])).toBe(true);
    expect(notACan('Citrus Rush', [MAX_CAN_ML + 100])).toBe(true);
    expect(notACan('Citrus Rush', [473, 710, null])).toBe(false);
    expect(notACan('Mixed Berry', [355])).toBe(false);
  });
});
