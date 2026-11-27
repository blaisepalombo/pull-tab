import { fitsBand, layoutMark, markWidth, MAX_SIZE, MIN_SIZE_ONE_WORD, shortMark } from './canMark';

/** The longest brand names in the real US catalog (local D1, 2026-11-26), plus edge cases. */
const LONGEST_REAL = [
  'Liquid Management Partners',
  'Ampurity Nutraceuticals',
  'Old World Quality Foods',
  '365 Whole Foods Market',
  'Cold Spring Brewing',
  'Herald Electronics',
  'Kirkland Signature',
  'Odyssey Functional',
  'Wilderness Athlete',
  'Applied Nutrition',
  'Clean Simple Eats',
  'Optimum Nutrition',
  'Voice Of The Swan',
  'Juice Performer',
  'CheongKwanJang',
  'Dong-A America',
  'Melting Forest',
  '5-hour Energy',
];
const EDGE = [
  'Halden',
  'Okto',
  'X',
  'Supercalifragilisticexpialidocious',
  'Café Ñandú',
  'A B C D E F G H I J K L',
  '   spaced   out   ',
  // Initials too long for the band: still cut to fit, never clipped.
  Array.from({ length: 20 }, () => 'W').join(' '),
];

describe('layoutMark', () => {
  it.each([...LONGEST_REAL, ...EDGE])('never clips "%s"', (brand) => {
    const layout = layoutMark(brand);
    expect(fitsBand(layout)).toBe(true);
    expect(layout.lines.length).toBeLessThanOrEqual(2);
    expect(layout.fontSize).toBeGreaterThanOrEqual(MIN_SIZE_ONE_WORD);
    expect(layout.fontSize).toBeLessThanOrEqual(MAX_SIZE);
  });

  it('keeps short brands on one line at the mockup size', () => {
    expect(layoutMark('Halden')).toMatchObject({ fontSize: MAX_SIZE, shortened: false, lines: [{ text: 'HALDEN' }] });
  });

  it('uses two lines split between words when that reads larger', () => {
    const layout = layoutMark('Kirkland Signature');
    expect(layout.lines.map((l) => l.text)).toEqual(['KIRKLAND', 'SIGNATURE']);
    expect(layout.lines[0]!.y).toBeLessThan(layout.lines[1]!.y);
  });

  it('splits camelCase brands at the humps, never inside a word', () => {
    expect(layoutMark('CheongKwanJang').lines.map((l) => l.text)).toEqual(['CHEONG', 'KWAN JANG']);
  });

  it('falls back to a short mark only when nothing else fits', () => {
    expect(layoutMark('365 Whole Foods Market')).toMatchObject({ shortened: true, lines: [{ text: '365 WFM' }] });
    expect(layoutMark('Liquid Management Partners').lines[0]!.text).toBe('LMP');
    expect(layoutMark('Halden').shortened).toBe(false);
  });

  it('is deterministic', () => {
    expect(layoutMark('Optimum Nutrition')).toEqual(layoutMark('Optimum Nutrition'));
  });
});

describe('shortMark', () => {
  it.each([
    ['365 Whole Foods Market', '365 WFM'],
    ['Liquid Management Partners', 'LMP'],
    ['Old World Quality Foods', 'OWQF'],
    ['Ampurity Nutraceuticals', 'AMPURITY'],
  ])('%s → %s', (brand, short) => {
    expect(shortMark(brand)).toBe(short);
  });

  it('cuts a single word only as far as it must', () => {
    const cut = shortMark('Supercalifragilisticexpialidocious');
    expect('SUPERCALIFRAGILISTICEXPIALIDOCIOUS'.startsWith(cut)).toBe(true);
    expect(cut.length).toBeGreaterThan(5);
  });
});

describe('markWidth', () => {
  it('grows with the text and the size', () => {
    expect(markWidth('WW', 8)).toBeGreaterThan(markWidth('II', 8));
    expect(markWidth('HALDEN', 8)).toBeCloseTo(markWidth('HALDEN', 4) * 2, 5);
  });

  it('counts unknown characters as wide, so they cannot overflow', () => {
    expect(markWidth('漢', 8)).toBeGreaterThanOrEqual(markWidth('W', 8));
  });
});

describe('layoutMark cache', () => {
  it('keeps brands that differ only by a trailing "s" apart (they once shared a cache key)', () => {
    expect(layoutMark('Kiss').lines[0]?.text).toBe('KISS');
    expect(layoutMark('Kis').lines[0]?.text).toBe('KIS');
  });
});
