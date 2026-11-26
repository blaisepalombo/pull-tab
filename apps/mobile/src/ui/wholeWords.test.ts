import { maxFontScale, text } from '@app/shared/tokens';
import { archivoCondensedExtraBold, textWidth } from '../theme/fontMetrics';
import { MIN_DISPLAY_SCALE, wholeWordScale } from './wholeWords';

/** Longest single words in the real catalog's flavors (local D1, 2026-11-26). */
const LONG_WORDS = ['Electrolytes', 'Passionfruit', 'Artificially', 'Wastelander', 'Antioxidant', 'Performance', 'Pomegranate'];
/** The drink page heading's width on a 375pt phone: screen minus gutters and card padding. */
const DRINK_PAGE_WIDTH = 375 - 2 * 20 - 2 * 20;

const widthAt = (word: string, scale: number, fontScale = 1) =>
  textWidth(archivoCondensedExtraBold, word.toUpperCase(), text.display.fontSize * Math.min(fontScale, maxFontScale.display) * scale);

describe('wholeWordScale', () => {
  it('leaves headings whose words already fit at the token size', () => {
    expect(wholeWordScale('Glacier Lime', 'display', DRINK_PAGE_WIDTH, 1)).toBe(1);
  });

  it.each(LONG_WORDS)('fits "%s" on one line on the drink page, even at the largest text size', (word) => {
    for (const fontScale of [1, 1.6, 3]) {
      const scale = wholeWordScale(`Liquid Shot ${word}`, 'display', DRINK_PAGE_WIDTH, fontScale);
      expect(widthAt(word, scale, fontScale)).toBeLessThanOrEqual(DRINK_PAGE_WIDTH);
    }
  });

  it('shrinks only as much as the longest word needs', () => {
    const narrow = 150;
    const scale = wholeWordScale('Pomegranate', 'display', narrow, 1);
    expect(scale).toBeLessThan(1);
    expect(widthAt('Pomegranate', scale)).toBeLessThanOrEqual(narrow);
    expect(widthAt('Pomegranate', Math.min(1, scale + 0.05))).toBeGreaterThan(narrow * 0.95);
  });

  it('never shrinks below the minimum, and waits for a measured width', () => {
    expect(wholeWordScale('Supercalifragilisticexpialidocious', 'display', 40, 1)).toBe(MIN_DISPLAY_SCALE);
    expect(wholeWordScale('Pomegranate', 'display', 0, 1)).toBe(1);
  });
});
