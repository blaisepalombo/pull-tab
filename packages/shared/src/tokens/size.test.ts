import { can, minTapTarget, parseHex, size } from './index';

describe('size', () => {
  it('draws every can at the 1:2 shape of its 64×128 viewBox', () => {
    for (const c of [size.canGrid, size.canDetail, size.canHero]) expect(c.height).toBe(c.width * 2);
  });

  it('keeps tappable controls at least the minimum tap target', () => {
    for (const h of [size.buttonHeight, size.scanButtonHeight, size.ratingTapTarget]) {
      expect(h).toBeGreaterThanOrEqual(minTapTarget);
    }
  });

  it('can colors are valid hex', () => {
    expect(() => parseHex(can.metal)).not.toThrow();
    expect(() => parseHex(can.highlight)).not.toThrow();
  });
});
