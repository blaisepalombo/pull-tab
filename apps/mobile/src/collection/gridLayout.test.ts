import { largeTextScale, maxFontScale } from '@app/shared/tokens';
import { size, space } from '../theme';
import { effectiveScale, maxScaleFor } from '../theme/fontScale';
import { gridLayout } from './gridLayout';

const PHONE = 375;

describe('gridLayout', () => {
  it.each([
    [1, 3],
    [1.1, 3],
    [largeTextScale, 3],
    [1.21, 2],
    [1.6, 2],
    [3.1, 2],
  ])('at text scale %s uses %s columns', (scale, columns) => {
    expect(gridLayout(PHONE, scale).columns).toBe(columns);
  });

  it('keeps the default card and can size at normal text', () => {
    expect(gridLayout(PHONE, 1)).toMatchObject({ cardHeight: size.gridCardHeight, rowHeight: size.gridCardHeight + space.xs, can: size.canGrid });
  });

  it('grows the can with the wider 2-column card, keeping its 1:2 shape', () => {
    const { can } = gridLayout(PHONE, 1.6);
    expect(can.width).toBeGreaterThan(size.canGrid.width);
    expect(can.width).toBeLessThanOrEqual(size.canGrid.width * 1.5);
    expect(can.height).toBe(can.width * 2);
  });

  it('fits every column inside the screen gutters', () => {
    for (const scale of [1, 1.6]) {
      const { columns, cardWidth } = gridLayout(PHONE, scale);
      expect(columns * cardWidth + (columns - 1) * space.xs).toBeLessThanOrEqual(PHONE - 2 * space.gutter);
    }
  });

  it('grows cards with text, and stops growing once every line hits its cap', () => {
    const normal = gridLayout(PHONE, 1).cardHeight;
    const large = gridLayout(PHONE, 1.4).cardHeight;
    const capped = gridLayout(PHONE, maxFontScale.text).cardHeight;
    expect(large).toBeGreaterThan(normal);
    expect(capped).toBeGreaterThan(large);
    expect(gridLayout(PHONE, 3).cardHeight).toBe(capped);
  });
});

describe('text scale caps (D-25)', () => {
  it('caps the small card labels lower than body text, and headings lowest', () => {
    expect(maxScaleFor('catalogNumber')).toBe(maxFontScale.label);
    expect(maxScaleFor('brandTag')).toBe(maxFontScale.label);
    expect(maxScaleFor('displayLarge')).toBe(maxFontScale.display);
    expect(maxScaleFor('caption')).toBe(maxFontScale.text);
    expect(maxFontScale.label).toBeLessThan(maxFontScale.text);
  });

  it('never shrinks text below its token size', () => {
    expect(effectiveScale('body', 0.8)).toBe(1);
    expect(effectiveScale('body', 2)).toBe(maxFontScale.text);
  });
});
