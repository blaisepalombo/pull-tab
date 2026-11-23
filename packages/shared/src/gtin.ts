/**
 * Barcode normalization (D-03).
 *
 * Every barcode that enters the system (catalog import, camera scan, API input)
 * goes through `normalizeGtin` and is stored and compared as a 14-digit GTIN.
 * The same can scans as UPC-A on Android and as EAN-13 with a leading zero on iOS;
 * both become the same GTIN-14 here.
 *
 * 8-digit codes are the hard case: UPC-E and EAN-8 are both 8 digits, and for a
 * UPC-E ending in 5-9 the two check digits are always equal, so the digits alone
 * can't say which it is. Without the scanner's format such a code is reported as
 * `ambiguous_8_digit`; use `gtinCandidates` to look up both readings.
 */

/**
 * Barcode formats. Names match expo-camera's `BarcodeType`, except `gtin14`,
 * which covers 14-digit input from the API or catalog import (`itf14` scans map to it).
 */
export type BarcodeFormat = 'ean13' | 'ean8' | 'upc_a' | 'upc_e' | 'gtin14' | 'itf14';

export type GtinError =
  | 'empty'
  | 'non_numeric'
  | 'bad_length'
  | 'bad_check_digit'
  | 'bad_upce_number_system'
  | 'all_zero'
  | 'ambiguous_8_digit';

/** A string known to be a valid 14-digit GTIN. */
export type Gtin14 = string & { readonly __brand: 'Gtin14' };

/** Formats a successful result can report. `itf14` input is reported as `gtin14`. */
export type DetectedFormat = Exclude<BarcodeFormat, 'itf14'>;

export type GtinResult =
  | { ok: true; gtin: Gtin14; format: DetectedFormat }
  | { ok: false; reason: GtinError };

/**
 * GS1 mod-10 check digit for a code body (all digits except the check digit).
 * Weights alternate 3, 1, 3, ... starting from the rightmost body digit.
 */
export function computeCheckDigit(body: string): number {
  let sum = 0;
  for (let i = 0; i < body.length; i++) {
    const digit = body.charCodeAt(body.length - 1 - i) - 48;
    sum += digit * (i % 2 === 0 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10;
}

/** True when the last digit of `code` is the correct check digit for the rest. */
export function hasValidCheckDigit(code: string): boolean {
  if (code.length < 2 || !/^\d+$/.test(code)) return false;
  return computeCheckDigit(code.slice(0, -1)) === Number(code[code.length - 1]);
}

/**
 * Expands an 8-digit UPC-E code (number system + 6 digits + check) to the 12-digit
 * UPC-A it stands for. Returns null when the input isn't 8 digits or the number
 * system isn't 0 or 1. Does not validate the check digit.
 */
export function expandUpcE(code: string): string | null {
  if (!/^\d{8}$/.test(code)) return null;
  const ns = code[0];
  if (ns !== '0' && ns !== '1') return null;
  const d = code.slice(1, 7);
  const last = d[5];
  let body: string;
  switch (last) {
    case '0':
    case '1':
    case '2':
      body = `${d.slice(0, 2)}${last}0000${d.slice(2, 5)}`;
      break;
    case '3':
      body = `${d.slice(0, 3)}00000${d.slice(3, 5)}`;
      break;
    case '4':
      body = `${d.slice(0, 4)}00000${d[4]}`;
      break;
    default:
      body = `${d.slice(0, 5)}0000${last}`;
  }
  const upcABody = `${ns}${body}`;
  return `${upcABody}${computeCheckDigit(upcABody)}`;
}

function toGtin14(code: string): Gtin14 {
  return code.padStart(14, '0') as Gtin14;
}

function clean(raw: string): string {
  return raw.replace(/[\s-]/g, '');
}

/** The UPC-A expansion of an 8-digit code if it's a valid UPC-E, else null. */
function validUpcE(code: string): string | null {
  const upcA = expandUpcE(code);
  return upcA !== null && code[7] === upcA[11] ? upcA : null;
}

/**
 * Normalizes any retail barcode to a GTIN-14.
 *
 * Pass the scanner's reported `format` when you have it. Without it, an 8-digit
 * code that is valid as both EAN-8 and UPC-E is rejected as `ambiguous_8_digit`.
 */
export function normalizeGtin(raw: string, format?: BarcodeFormat): GtinResult {
  const code = clean(raw);
  if (code.length === 0) return { ok: false, reason: 'empty' };
  if (!/^\d+$/.test(code)) return { ok: false, reason: 'non_numeric' };
  if (/^0+$/.test(code)) return { ok: false, reason: 'all_zero' };

  if (code.length === 8) {
    if (format === 'upc_e') {
      const upcA = expandUpcE(code);
      if (upcA === null) return { ok: false, reason: 'bad_upce_number_system' };
      if (code[7] !== upcA[11]) return { ok: false, reason: 'bad_check_digit' };
      return { ok: true, gtin: toGtin14(upcA), format: 'upc_e' };
    }
    if (!hasValidCheckDigit(code)) {
      // Not a valid EAN-8. Without a hint it may still be a valid UPC-E.
      if (format === undefined) {
        const upcA = validUpcE(code);
        if (upcA !== null) return { ok: true, gtin: toGtin14(upcA), format: 'upc_e' };
      }
      return { ok: false, reason: 'bad_check_digit' };
    }
    if (format === undefined && validUpcE(code) !== null) return { ok: false, reason: 'ambiguous_8_digit' };
    return { ok: true, gtin: toGtin14(code), format: 'ean8' };
  }

  let detected: DetectedFormat;
  switch (code.length) {
    case 12:
      detected = 'upc_a';
      break;
    case 13:
      detected = 'ean13';
      break;
    case 14:
      detected = 'gtin14';
      break;
    default:
      return { ok: false, reason: 'bad_length' };
  }
  if (!hasValidCheckDigit(code)) return { ok: false, reason: 'bad_check_digit' };
  return { ok: true, gtin: toGtin14(code), format: detected };
}

/**
 * Every GTIN-14 a barcode could mean. One entry for an unambiguous code, two for an
 * 8-digit code valid as both EAN-8 and UPC-E (EAN-8 reading first), none for invalid input.
 * Catalog lookups use this so a code stored under either reading is still found.
 */
export function gtinCandidates(raw: string, format?: BarcodeFormat): Gtin14[] {
  const result = normalizeGtin(raw, format);
  if (result.ok) return [result.gtin];
  if (result.reason !== 'ambiguous_8_digit') return [];
  const code = clean(raw);
  const upcA = validUpcE(code);
  return upcA === null ? [toGtin14(code)] : [toGtin14(code), toGtin14(upcA)];
}

/** True when `value` is already a valid, normalized GTIN-14. */
export function isGtin14(value: string): value is Gtin14 {
  return /^\d{14}$/.test(value) && !/^0+$/.test(value) && hasValidCheckDigit(value);
}
