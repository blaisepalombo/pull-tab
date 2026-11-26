import { formatSize, formatSizes, mlToFlOz, SIZE_NOT_LISTED } from './size';

describe('mlToFlOz (D-31)', () => {
  it.each([
    [355, 12],
    [473, 16],
    [250, 8.4],
    [458, 15.5],
    [568, 19.2],
    [710, 24],
  ])('%s ml snaps to the %s fl oz can', (ml, oz) => {
    expect(mlToFlOz(ml)).toBe(oz);
  });

  it('rounds sizes that are not a standard can to one decimal', () => {
    expect(mlToFlOz(330)).toBe(11.2);
    expect(mlToFlOz(500)).toBe(16.9);
  });
});

describe('formatSize', () => {
  it('shows fl oz in the US and ml elsewhere, without a trailing .0', () => {
    expect(formatSize(355, 'US')).toBe('12 fl oz');
    expect(formatSize(473, 'US')).toBe('16 fl oz');
    expect(formatSize(250, 'US')).toBe('8.4 fl oz');
    expect(formatSize(250, 'GB')).toBe('250 ml');
  });

  it('labels an unknown size instead of guessing (D-30)', () => {
    expect(formatSize(null, 'US')).toBe(SIZE_NOT_LISTED);
    expect(SIZE_NOT_LISTED).toBe('Size not listed');
  });
});

describe('formatSizes', () => {
  it('lists distinct sizes smallest first with the unit once', () => {
    expect(formatSizes([473, 355, 473], 'US')).toBe('12 · 16 fl oz');
    expect(formatSizes([473, 355], 'GB')).toBe('355 · 473 ml');
  });

  it('handles unknown sizes', () => {
    expect(formatSizes([null], 'US')).toBe('Size not listed');
    expect(formatSizes([355, null], 'US')).toBe('12 fl oz · size not listed');
    expect(formatSizes([], 'US')).toBe('Size not listed');
  });
});
