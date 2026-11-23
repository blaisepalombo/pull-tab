import {
  computeCheckDigit,
  expandUpcE,
  gtinCandidates,
  hasValidCheckDigit,
  isGtin14,
  normalizeGtin,
  type BarcodeFormat,
} from './gtin';

function gtinOf(raw: string, format?: BarcodeFormat): string {
  const result = normalizeGtin(raw, format);
  if (!result.ok) throw new Error(`expected ${raw} to normalize, got ${result.reason}`);
  return result.gtin;
}

/** Builds a valid 8-digit UPC-E from a number system and 6 core digits. */
function upcE(ns: '0' | '1', core: string): string {
  const upcA = expandUpcE(`${ns}${core}0`);
  if (upcA === null) throw new Error('bad test input');
  return `${ns}${core}${upcA[11]}`;
}

describe('computeCheckDigit', () => {
  it.each([
    ['400638133393', 1], // EAN-13 4006381333931
    ['03600029145', 2], // UPC-A 036000291452
    ['9638507', 4], // EAN-8 96385074
    ['01234500006', 5], // UPC-A expanded from UPC-E 01234565
  ])('body %s -> %i', (body, digit) => {
    expect(computeCheckDigit(body)).toBe(digit);
  });
});

describe('hasValidCheckDigit', () => {
  it('accepts valid codes and rejects a wrong final digit', () => {
    expect(hasValidCheckDigit('4006381333931')).toBe(true);
    expect(hasValidCheckDigit('4006381333932')).toBe(false);
  });
  it('rejects non-numeric and too-short input', () => {
    expect(hasValidCheckDigit('40063813339a1')).toBe(false);
    expect(hasValidCheckDigit('5')).toBe(false);
  });
});

describe('expandUpcE', () => {
  it.each([
    ['01234505', '012000003455'], // last digit 0-2
    ['01234531', '012300000451'], // last digit 3
    ['01234543', '012340000053'], // last digit 4
    ['01234565', '012345000065'], // last digit 5-9
  ])('%s -> %s', (code, upcA) => {
    expect(expandUpcE(code)).toBe(upcA);
  });

  it('supports number system 1', () => {
    const upcA = expandUpcE(upcE('1', '123456'));
    expect(upcA?.slice(0, 11)).toBe('11234500006');
    expect(hasValidCheckDigit(upcA ?? '')).toBe(true);
  });

  it('accepts only 8 digits with number system 0 or 1', () => {
    expect(expandUpcE('123456')).toBeNull();
    expect(expandUpcE('0123456')).toBeNull();
    expect(expandUpcE('21234565')).toBeNull();
  });
});

describe('normalizeGtin', () => {
  it('pads each format to 14 digits', () => {
    expect(gtinOf('036000291452')).toBe('00036000291452');
    expect(gtinOf('4006381333931')).toBe('04006381333931');
    expect(gtinOf('96385074')).toBe('00000096385074');
    expect(gtinOf('00036000291452')).toBe('00036000291452');
  });

  it('reports the detected format', () => {
    expect(normalizeGtin('036000291452')).toEqual({ ok: true, gtin: '00036000291452', format: 'upc_a' });
    expect(normalizeGtin('4006381333931')).toMatchObject({ format: 'ean13' });
    expect(normalizeGtin('96385074')).toMatchObject({ format: 'ean8' });
    expect(normalizeGtin('00036000291452')).toMatchObject({ format: 'gtin14' });
    expect(normalizeGtin('00036000291452', 'itf14')).toMatchObject({ format: 'gtin14' });
  });

  it('gives the same GTIN for UPC-A on Android and leading-zero EAN-13 on iOS', () => {
    expect(gtinOf('036000291452', 'upc_a')).toBe(gtinOf('0036000291452', 'ean13'));
  });

  it('gives the same GTIN for a UPC-E code and its UPC-A expansion', () => {
    expect(gtinOf('01234565', 'upc_e')).toBe(gtinOf('012345000065'));
  });

  it('strips spaces and hyphens', () => {
    expect(gtinOf(' 0 36000-29145 2 ')).toBe('00036000291452');
  });

  describe('8-digit codes', () => {
    it('follows the scanner format when given', () => {
      expect(gtinOf('01234565', 'upc_e')).toBe('00012345000065');
      expect(gtinOf('01234565', 'ean8')).toBe('00000001234565');
    });

    it.each(['5', '6', '7', '8', '9'])('rejects a UPC-E ending in %s as ambiguous without a format', (last) => {
      const code = upcE('0', `12345${last}`);
      expect(hasValidCheckDigit(code)).toBe(true); // also a valid EAN-8
      expect(normalizeGtin(code)).toEqual({ ok: false, reason: 'ambiguous_8_digit' });
    });

    it('resolves to UPC-E without a format when the code is not a valid EAN-8', () => {
      expect(hasValidCheckDigit('01234505')).toBe(false);
      expect(normalizeGtin('01234505')).toEqual({ ok: true, gtin: '00012000003455', format: 'upc_e' });
    });

    it('resolves to EAN-8 without a format when it cannot be a UPC-E', () => {
      expect(normalizeGtin('96385074')).toEqual({ ok: true, gtin: '00000096385074', format: 'ean8' });
    });

    it('rejects a UPC-E with a wrong check digit or number system', () => {
      expect(normalizeGtin('01234564', 'upc_e')).toEqual({ ok: false, reason: 'bad_check_digit' });
      expect(normalizeGtin('21234565', 'upc_e')).toEqual({ ok: false, reason: 'bad_upce_number_system' });
    });

    it('rejects short UPC-E forms, which have no check digit', () => {
      expect(normalizeGtin('123456', 'upc_e')).toEqual({ ok: false, reason: 'bad_length' });
      expect(normalizeGtin('1234565', 'upc_e')).toEqual({ ok: false, reason: 'bad_length' });
    });
  });

  it.each([
    ['', 'empty'],
    ['   ', 'empty'],
    ['03600029145X', 'non_numeric'],
    ['00000000', 'all_zero'],
    ['000000000000', 'all_zero'],
    ['1234567', 'bad_length'],
    ['123456789012345', 'bad_length'],
    ['036000291453', 'bad_check_digit'],
    ['96385075', 'bad_check_digit'],
  ])('rejects %p with %s', (raw, reason) => {
    expect(normalizeGtin(raw)).toEqual({ ok: false, reason });
  });
});

describe('gtinCandidates', () => {
  it('returns both readings of an ambiguous 8-digit code, EAN-8 first', () => {
    expect(gtinCandidates('01234565')).toEqual(['00000001234565', '00012345000065']);
  });

  it('returns one reading when the format is known or the code is unambiguous', () => {
    expect(gtinCandidates('01234565', 'upc_e')).toEqual(['00012345000065']);
    expect(gtinCandidates('036000291452')).toEqual(['00036000291452']);
  });

  it('returns nothing for invalid input', () => {
    expect(gtinCandidates('036000291453')).toEqual([]);
    expect(gtinCandidates('abc')).toEqual([]);
  });
});

describe('isGtin14', () => {
  it('accepts only valid, non-zero 14-digit codes', () => {
    expect(isGtin14('00036000291452')).toBe(true);
    expect(isGtin14('036000291452')).toBe(false);
    expect(isGtin14('00036000291453')).toBe(false);
    expect(isGtin14('00000000000000')).toBe(false);
  });
});
