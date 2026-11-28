import {
  contrastRatio,
  fontFamily,
  fontFiles,
  fontSize,
  minLineHeightRatio,
  ink,
  paper,
  parseHex,
  readableTextOn,
  relativeLuminance,
  space,
  text,
  themes,
  type ColorTokens,
} from './index';

const AA_TEXT = 4.5;
const AA_GRAPHICS = 3;

describe('contrast helpers', () => {
  it('matches known WCAG values', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
    expect(relativeLuminance('#FFFFFF')).toBeCloseTo(1, 5);
  });

  it('parses short and long hex and rejects junk', () => {
    expect(parseHex('#fff')).toEqual([255, 255, 255]);
    expect(parseHex('#1F4FD8')).toEqual([31, 79, 216]);
    expect(() => parseHex('blue')).toThrow();
    expect(() => parseHex('#12345')).toThrow();
  });

  it('picks the more readable text color', () => {
    expect(readableTextOn('#C8F04A', '#16201C', '#F6F7F4')).toBe('#16201C');
    expect(readableTextOn('#120A2A', '#16201C', '#F6F7F4')).toBe('#F6F7F4');
  });
});

describe.each(Object.entries(themes) as [string, ColorTokens][])('%s theme', (_name, t) => {
  it('every token is a valid hex color', () => {
    for (const value of Object.values(t)) expect(() => parseHex(value)).not.toThrow();
  });

  it.each([
    ['text', 'background'],
    ['text', 'card'],
    ['textMuted', 'background'],
    ['textMuted', 'card'],
    ['logged', 'background'],
    ['logged', 'card'],
    ['logged', 'loggedWash'],
    ['logged', 'well'],
    ['onPrimary', 'primary'],
  ] as [keyof ColorTokens, keyof ColorTokens][])('%s on %s passes WCAG AA', (fg, bg) => {
    expect(contrastRatio(t[fg], t[bg])).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it.each([
    ['lineStrong', 'background'],
    ['lineStrong', 'card'],
  ] as [keyof ColorTokens, keyof ColorTokens][])('%s on %s passes 3:1 for graphics', (fg, bg) => {
    expect(contrastRatio(t[fg], t[bg])).toBeGreaterThanOrEqual(AA_GRAPHICS);
  });
});

describe('themes', () => {
  it('paper and ink define the same tokens', () => {
    expect(Object.keys(ink).sort()).toEqual(Object.keys(paper).sort());
  });
});

describe('typography', () => {
  it('every text style uses a size from the scale and a registered family', () => {
    const families = Object.values(fontFamily) as string[];
    for (const style of Object.values(text)) {
      expect(fontSize).toContain(style.fontSize);
      expect(families).toContain(style.fontFamily);
      expect(style.lineHeight).toBeGreaterThanOrEqual(style.fontSize * 0.95);
    }
  });

  it('UI and mono line heights clear the font height, so Android does not clip them', () => {
    for (const [name, style] of Object.entries(text)) {
      if (style.fontFamily === fontFamily.display) continue;
      expect([name, style.lineHeight >= style.fontSize * minLineHeightRatio]).toEqual([name, true]);
    }
  });

  it('every family has a font file', () => {
    for (const family of Object.values(fontFamily)) expect(fontFiles[family]).toMatch(/\.ttf$/);
  });
});

describe('space', () => {
  it('stays on the 4pt grid', () => {
    for (const value of Object.values(space)) expect(value % 4).toBe(0);
  });
});
