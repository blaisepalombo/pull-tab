import { can, minTapTarget, parseHex, size, space, stroke } from './index';

describe('size', () => {
  it('draws every can at the 1:2 shape of its 64×128 viewBox', () => {
    for (const c of [size.canGrid, size.canDetail, size.canHero]) expect(c.height).toBe(c.width * 2);
  });

  it('keeps tappable controls at least the minimum tap target', () => {
    for (const h of [size.buttonHeight, size.scanButtonHeight, size.scanButtonWidth, size.ratingTapTarget]) {
      expect(h).toBeGreaterThanOrEqual(minTapTarget);
    }
  });

  it('fits the Scan button inside the tab bar with the grid step around it', () => {
    expect(size.tabBar).toBeGreaterThanOrEqual(size.scanButtonHeight + 2 * space.xs);
    expect(size.tabBar - 2 * stroke.hairline).toBeGreaterThanOrEqual(minTapTarget);
  });

  it('keeps the tab bar on the grid and its icons one step above standard', () => {
    expect(size.tabBar % 8).toBe(0);
    expect(size.scanButtonWidth % 8).toBe(0);
    for (const s of Object.values(size.tabIcon)) {
      expect(s).toBeGreaterThan(size.icon);
      expect(s % 2).toBe(0);
    }
    expect(size.tabUnderline).toBeLessThanOrEqual(Math.min(...Object.values(size.tabIcon)));
  });

  it('can colors are valid hex', () => {
    expect(() => parseHex(can.metal)).not.toThrow();
    expect(() => parseHex(can.highlight)).not.toThrow();
  });
});
