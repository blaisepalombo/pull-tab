import { describe, expect, it } from 'vitest';
import { toInput, toMask } from '../src/images/segment';

describe('IS-Net pre- and post-processing', () => {
  it('scales by the max value, subtracts the ImageNet mean and lays channels out NCHW', () => {
    // 2 × 2 image: one white pixel, the rest black.
    const rgb = new Uint8Array([255, 255, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const input = toInput(rgb, 2);
    expect(input).toHaveLength(12);
    expect(input[0]).toBeCloseTo(1 - 0.485); // R plane, white pixel
    expect(input[1]).toBeCloseTo(-0.485); // R plane, black pixel
    expect(input[4]).toBeCloseTo(1 - 0.456); // G plane starts after 4 values
    expect(input[8]).toBeCloseTo(1 - 0.406); // B plane
  });

  it('does not divide by zero on an all-black image', () => {
    expect([...toInput(new Uint8Array(12), 2)].every(Number.isFinite)).toBe(true);
  });

  it('min-max normalizes the prediction to a 0-255 mask', () => {
    const mask = toMask(new Float32Array([-2, 0, 2, 1]), 2);
    expect(mask).toEqual({ width: 2, height: 2, data: new Uint8Array([0, 128, 255, 191]) });
  });

  it('gives a flat prediction an all-zero mask', () => {
    expect([...toMask(new Float32Array([0.5, 0.5, 0.5, 0.5]), 2).data]).toEqual([0, 0, 0, 0]);
  });
});
