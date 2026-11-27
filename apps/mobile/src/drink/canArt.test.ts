import { flavorFits, layoutFlavor, layoutLabel, FLAVOR_MIN } from './canLabel';
import { fitsBand, layoutMark } from './canMark';
import { motifFor, stableHash } from './canMotif';
import { size, space } from '../theme';
import { BASELINE, bandBox, canShapeFor, centeredViewBox, drawnBounds, SHAPES, shapeForSizes, shapeForVariants, type BandPosition, type CanShape } from './canShape';

const ALL_SHAPES: CanShape[] = ['shot', 'slim', 'standard', 'tall'];
const POSITIONS: BandPosition[] = ['high', 'middle', 'low'];

/** The longest flavors in the real US catalog (local D1, 2026-11-26). */
const LONG_FLAVORS = [
  'Nitrogen Infused Berries & Cream Naturally & Artificially',
  'Tropical Vibe Starfruit Pineapple Edition',
  'Tropical Citrus Nutrient Enhanced Water',
  'Rehab tea dragon fruit tea dragon fruit',
  'Organic Guava Passion Fruit Plant Based',
  'Caffeine & B Vitamins Acai Berry Storm',
  '4c Rush Hydration Electrolytes',
  'Pomegranate',
  'Supercalifragilisticexpialidocious',
];
const LONG_BRANDS = ['365 Whole Foods Market', 'Liquid Management Partners', 'Kirkland Signature', 'CheongKwanJang', 'Halden'];

describe('shapeForSizes (#28)', () => {
  it.each([
    [[59], 'shot'],
    [[60, 473], 'shot'],
    [[118], 'shot'],
    [[121], 'slim'],
    [[250], 'slim'],
    [[248], 'slim'],
    [[355], 'standard'],
    [[355, 473], 'standard'],
    [[473], 'tall'],
    [[710], 'tall'],
    [[], 'standard'],
    [[null], 'standard'],
    [[null, 473], 'tall'],
    [[NaN], 'standard'],
    [[0, 473], 'tall'],
  ] as [(number | null)[], CanShape][])('%j ml → %s', (sizes, shape) => {
    expect(shapeForSizes(sizes)).toBe(shape);
  });

  it('treats a single can with no size as unknown', () => {
    expect(shapeForVariants([{ sizeMl: null as unknown as number, packCount: 1 }])).toBe('standard');
  });

  it('computes again for a new catalog view', () => {
    let calls = 0;
    const make = (ml: number) => ({ variantsFor: () => (calls++, [{ sizeMl: ml, packCount: 1 }]) });
    expect(canShapeFor(make(59), 'd1')).toBe('shot');
    expect(canShapeFor(make(473), 'd1')).toBe('tall');
    expect(calls).toBe(2);
  });

  it('ignores multipacks when single cans exist', () => {
    expect(shapeForVariants([{ sizeMl: 250, packCount: 4 }, { sizeMl: 473, packCount: 1 }])).toBe('tall');
    expect(shapeForVariants([{ sizeMl: 250, packCount: 4 }])).toBe('slim');
  });

  it('caches per catalog view', () => {
    let calls = 0;
    const view = { variantsFor: () => (calls++, [{ sizeMl: 59, packCount: 1 }]) };
    expect(canShapeFor(view, 'd1')).toBe('shot');
    expect(canShapeFor(view, 'd1')).toBe('shot');
    expect(calls).toBe(1);
  });
});

describe('shape geometry', () => {
  it.each(ALL_SHAPES)('%s stands on the shared baseline inside the viewBox', (shape) => {
    const g = SHAPES[shape];
    expect(g.body.y + g.body.height).toBe(BASELINE);
    for (const r of [g.lid, g.body, ...(g.neck ? [g.neck] : [])]) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.width).toBeLessThanOrEqual(64);
      expect(r.y).toBeGreaterThanOrEqual(0);
    }
  });

  it.each(ALL_SHAPES.flatMap((s) => POSITIONS.map((p) => [s, p] as const)))('%s band at %s sits inside the body', (shape, position) => {
    const { body } = SHAPES[shape];
    const band = bandBox(shape, position);
    expect(band.centerY - band.height / 2).toBeGreaterThanOrEqual(body.y + 2);
    expect(band.centerY + band.height / 2).toBeLessThanOrEqual(body.y + body.height - 2);
  });
});

describe('motifFor', () => {
  it('is stable for a brand', () => {
    expect(motifFor('brand-a')).toEqual(motifFor('brand-a'));
    expect(stableHash('brand-a')).toBe(stableHash('brand-a'));
  });

  it('uses every band position and every extra across brands', () => {
    const motifs = Array.from({ length: 60 }, (_, i) => motifFor(`brand-${i}`));
    expect(new Set(motifs.map((m) => m.band)).size).toBe(3);
    expect(new Set(motifs.map((m) => m.extra)).size).toBe(4);
  });
});

describe('layoutLabel', () => {
  const cases = ALL_SHAPES.flatMap((shape) =>
    POSITIONS.flatMap((position) => LONG_FLAVORS.map((flavor, i) => [shape, position, LONG_BRANDS[i % LONG_BRANDS.length]!, flavor] as const)),
  );

  it.each(cases)('%s / %s: "%s" + "%s" never clips', (shape, position, brand, flavor) => {
    const band = bandBox(shape, position);
    const label = layoutLabel(brand, flavor, band);
    const top = band.centerY - band.height / 2;
    const brandBox = { ...band, height: band.height * 0.6, centerY: top + band.height * 0.3 };
    const flavorBox = { ...band, height: band.height * 0.4, centerY: top + band.height * 0.8 };
    expect(fitsBand(label.brand, brandBox)).toBe(true);
    expect(flavorFits(label.flavor, flavorBox)).toBe(true);
    expect(label.flavor.lines.length).toBeLessThanOrEqual(2);
    expect(label.flavor.fontSize).toBeGreaterThanOrEqual(FLAVOR_MIN);
  });

  it('gives a short flavor one line at full size', () => {
    const band = bandBox('tall', 'middle');
    expect(layoutFlavor('Cedar Lime', { ...band, height: 16 })).toMatchObject({ lines: [{ text: 'CEDAR LIME' }], truncated: false });
  });

  it('cuts a flavor too long for two lines with an ellipsis, between words when it can', () => {
    const band = bandBox('shot', 'middle');
    const layout = layoutFlavor(LONG_FLAVORS[0]!, { ...band, height: band.height * 0.4 });
    expect(layout.truncated).toBe(true);
    expect(layout.lines.at(-1)?.text.endsWith('…')).toBe(true);
    expect(layout.lines.every((l) => !l.text.includes('  '))).toBe(true);
  });

  it('cuts to one line in a box too short for two', () => {
    const band = bandBox('tall', 'middle');
    const box = { ...band, height: FLAVOR_MIN * 1.3 };
    const layout = layoutFlavor(LONG_FLAVORS[0]!, box);
    expect(layout.lines).toHaveLength(1);
    expect(layout.lines[0]?.text.endsWith('…')).toBe(true);
    expect(flavorFits(layout, box)).toBe(true);
  });

  it('never splits a surrogate pair when cutting a long word', () => {
    const band = bandBox('shot', 'middle');
    const layout = layoutFlavor('Supercalifragilisticexpialidocious🍒🍒🍒🍒🍒🍒', { ...band, height: FLAVOR_MIN * 1.3 });
    const text = layout.lines[0]!.text;
    // A high surrogate not followed by a low one would be half an emoji.
    expect(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(text)).toBe(false);
    expect(text.endsWith('…')).toBe(true);
  });

  it('keys the mark cache by box', () => {
    const wide = bandBox('tall', 'middle');
    const narrow = bandBox('shot', 'middle');
    const inWide = layoutMark('Kirkland Signature', wide);
    const inNarrow = layoutMark('Kirkland Signature', narrow);
    // Different boxes get their own layout (one shrunk line vs two lines here), and each fits its own box.
    expect(inNarrow).not.toBe(inWide);
    expect(inNarrow.lines[0]!.y).not.toBe(inWide.lines[0]!.y);
    expect(fitsBand(inWide, wide)).toBe(true);
    expect(fitsBand(inNarrow, narrow)).toBe(true);
  });

  it('gives a flavor the whole band when there is no brand', () => {
    const band = bandBox('tall', 'middle');
    const label = layoutLabel('', 'Cedar Lime', band);
    expect(label.brand.lines).toEqual([]);
    expect(Math.abs(label.flavor.lines[0]!.y - band.centerY)).toBeLessThan(3);
  });

  it('lets the brand use the whole band when there is no flavor', () => {
    const band = bandBox('tall', 'middle');
    expect(layoutLabel('Halden', '', band).flavor.lines).toEqual([]);
  });
});

describe('optical centering (#28)', () => {
  /** Space above and below the drawn can, in px, when an SVG of `svg` size sits centered in a `well`. */
  function spaceAroundPx(shape: CanShape, svg: { width: number; height: number }, wellHeight: number) {
    const [, yStr, , hStr] = centeredViewBox(shape).split(' ');
    const vbY = Number(yStr);
    const scale = svg.height / Number(hStr);
    const svgTop = (wellHeight - svg.height) / 2;
    const { top, bottom } = drawnBounds(shape);
    return { above: svgTop + (top - vbY) * scale, below: wellHeight - (svgTop + (bottom - vbY) * scale) };
  }

  it.each(ALL_SHAPES.flatMap((shape) => [
    [shape, 'grid card', size.canGrid, size.canGrid.height + 2 * space.sm] as const,
    [shape, 'drink page well', size.canDetail, size.canDetailWell.height] as const,
    [shape, 'added screen well', size.canHero, size.canHeroWellHeight] as const,
  ]))('%s in the %s has equal space above and below (within 1 px)', (shape, _where, svg, wellHeight) => {
    const { above, below } = spaceAroundPx(shape, svg, wellHeight);
    expect(Math.abs(above - below)).toBeLessThanOrEqual(1);
    expect(above).toBeGreaterThan(0);
  });

  it('puts every shape on the same visual midline', () => {
    const mids = ALL_SHAPES.map((shape) => {
      const { above, below } = spaceAroundPx(shape, size.canDetail, size.canDetailWell.height);
      return (above + (size.canDetailWell.height - below)) / 2;
    });
    for (const m of mids) expect(Math.abs(m - size.canDetailWell.height / 2)).toBeLessThanOrEqual(1);
  });
});
