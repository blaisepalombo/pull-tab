import { ink, parseHex, type ColorTokens } from './index';

describe('ink theme', () => {
  it('is true black with neutral greys; only the Logged mark has a hue (D-27)', () => {
    expect(ink.background).toBe('#000000');
    for (const [name, value] of Object.entries(ink) as [keyof ColorTokens, string][]) {
      if (name === 'logged' || name === 'loggedWash') continue;
      const [r, g, b] = parseHex(value);
      expect([name, g, b]).toEqual([name, r, r]);
    }
  });
});
