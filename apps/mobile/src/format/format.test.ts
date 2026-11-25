import { formatAgo, formatCatalogNumber, formatPercent, formatStampDate, joinValues } from './format';

describe('format', () => {
  it('pads catalog numbers to four digits', () => {
    expect(formatCatalogNumber(88)).toBe('No.0088');
    expect(formatCatalogNumber(412)).toBe('No.0412');
    expect(formatCatalogNumber(12345)).toBe('No.12345');
  });

  it('formats stamp dates', () => {
    expect(formatStampDate(new Date(2026, 10, 14, 12).toISOString())).toBe('14 NOV 2026');
  });

  it('formats percent with one decimal and no divide by zero', () => {
    expect(formatPercent(142, 531)).toBe('26.7%');
    expect(formatPercent(0, 0)).toBe('0%');
    expect(formatPercent(3, 3)).toBe('100%');
  });

  it('formats relative times', () => {
    const now = new Date('2026-11-23T12:00:00.000Z');
    const ago = (min: number) => new Date(now.getTime() - min * 60000).toISOString();
    expect(formatAgo(ago(0), now)).toBe('now');
    expect(formatAgo(ago(5), now)).toBe('5 min');
    expect(formatAgo(ago(180), now)).toBe('3 h');
    expect(formatAgo(ago(60 * 48), now)).toBe('2 d');
  });

  it('joins distinct sorted values with units', () => {
    expect(joinValues([473, 355, 473], 'ml')).toBe('355 ml · 473 ml');
  });
});
