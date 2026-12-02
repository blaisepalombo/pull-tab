import { size, space } from '../theme';
import { tabBarMetrics } from './tabBarLayout';

describe('tabBarMetrics', () => {
  it('floats the bar space.md above the edge on phones without a home indicator', () => {
    expect(tabBarMetrics(0)).toEqual({ bottom: space.md, height: size.tabBar, clearance: space.md + size.tabBar + space.md });
  });

  it('rests the bar on the home indicator inset', () => {
    expect(tabBarMetrics(34)).toEqual({ bottom: 34, height: size.tabBar, clearance: 34 + size.tabBar + space.md });
  });

  it('lifts a thin inset (Android gesture bar) to space.md', () => {
    expect(tabBarMetrics(8).bottom).toBe(space.md);
  });

  it('always leaves room between the last content and the bar', () => {
    for (const inset of [0, 8, 20, 34, 48]) {
      const m = tabBarMetrics(inset);
      expect(m.clearance).toBeGreaterThan(m.bottom + m.height);
    }
  });
});
