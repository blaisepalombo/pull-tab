import { parseAmount } from './submitNewDrink';

describe('parseAmount (amounts typed off the can, #14)', () => {
  it('reads blank as not given, and plain or decimal numbers as they are', () => {
    expect(parseAmount('', 500)).toBeNull();
    expect(parseAmount('  ', 500)).toBeNull();
    expect(parseAmount('0', 500)).toBe(0);
    expect(parseAmount(' 160 ', 500)).toBe(160);
    expect(parseAmount('12.5', 100)).toBe(12.5);
    expect(parseAmount('12,5', 100)).toBe(12.5);
  });

  it('reads a number still being typed', () => {
    expect(parseAmount('8.', 500)).toBe(8);
    expect(parseAmount('.5', 100)).toBe(0.5);
  });

  it('refuses a thousands separator instead of misreading it', () => {
    expect(parseAmount('1,000', 500)).toBe('invalid');
    expect(parseAmount('1,000', 5000)).toBe('invalid');
  });

  it('refuses text, signs, exponents and amounts over the limit', () => {
    for (const raw of ['abc', '160mg', '1e3', '-1', '1.2.3', '.', ',', '500.4', '501']) expect(parseAmount(raw, 500)).toBe('invalid');
  });
});
