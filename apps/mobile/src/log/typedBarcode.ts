import { normalizeGtin, type DetectedFormat, type Gtin14 } from '@app/shared/gtin';

/** What a search query says as a barcode. Digits are only ever read through `normalizeGtin` (D-03). */
export type TypedBarcode =
  /** Not digits: a name search. */
  | { kind: 'none' }
  /** Digits, but not yet a whole barcode (under 8, or 9 to 11). */
  | { kind: 'partial'; digits: string }
  /** Digits that can't be a barcode: a wrong check digit, all zeros, or too many digits. */
  | { kind: 'invalid'; digits: string; reason: 'checkDigit' | 'length' }
  /** A whole, valid barcode, with the format to look it up and add it under. */
  | { kind: 'ready'; digits: string; format: DetectedFormat; gtin: Gtin14 };

/** People type barcodes the way they're printed: "0 12345 67890 5". */
const DIGITS_AS_PRINTED = /^[\d\s-]+$/;

/**
 * Reads typed barcode digits. A typed 8-digit code valid both as EAN-8 and as UPC-E is read as
 * UPC-E (D-42): US cans carry UPC-E, and the lookup and the add both need one reading.
 */
export function readTypedBarcode(query: string): TypedBarcode {
  const q = query.trim();
  if (!q || !DIGITS_AS_PRINTED.test(q)) return { kind: 'none' };
  const digits = q.replace(/[\s-]/g, '');
  if (!digits) return { kind: 'none' };
  if (digits.length > 14) return { kind: 'invalid', digits, reason: 'length' };
  if (digits.length < 8 || (digits.length > 8 && digits.length < 12)) return { kind: 'partial', digits };
  let result = normalizeGtin(digits);
  if (!result.ok && result.reason === 'ambiguous_8_digit') result = normalizeGtin(digits, 'upc_e');
  if (!result.ok) return { kind: 'invalid', digits, reason: 'checkDigit' };
  return { kind: 'ready', digits, format: result.format, gtin: result.gtin };
}

/** What search shows for typed digits that aren't an instant result on the phone. */
export type TypedLookup =
  | { kind: 'idle' }
  | { kind: 'hint' }
  | { kind: 'invalid'; reason: 'checkDigit' | 'length' }
  | { kind: 'looking'; digits: string }
  /** Opened its page; kept so the drink still shows when you come back. */
  | { kind: 'found'; digits: string; drinkId: string; gtin: Gtin14 }
  | { kind: 'unknown'; digits: string; format: DetectedFormat }
  | { kind: 'offline' | 'serverDown' | 'failed'; digits: string }
  | { kind: 'ambiguous' };

const MESSAGES = {
  hint: 'Type every digit under the barcode, including the small ones at each end.',
  checkDigit: "These digits don't make a barcode. Check them against the can.",
  length: "That's too many digits for a barcode.",
  looking: 'Looking it up…',
  unknown: 'No drink has this barcode yet. You can add it.',
  unknownNoServer: "No drink has this barcode yet. Adding one needs a connection to Pull Tab, and this build doesn't have one.",
  offline: "Couldn't reach Pull Tab to look this barcode up. Check your connection and try again.",
  serverDown: "Pull Tab isn't responding right now. Try again in a moment.",
  failed: "Couldn't look this barcode up. Try again.",
  ambiguous: 'This barcode matches more than one drink. Search by name instead.',
} as const;

/** The one line search shows for a lookup state, or null for none. `canAdd` is false with no server. */
export function typedLookupMessage(state: TypedLookup, canAdd = true): string | null {
  switch (state.kind) {
    case 'unknown':
      return canAdd ? MESSAGES.unknown : MESSAGES.unknownNoServer;
    case 'idle':
    case 'found':
      return null;
    case 'invalid':
      return MESSAGES[state.reason];
    default:
      return MESSAGES[state.kind];
  }
}

/** Whether a state can be retried: the server wasn't reached or failed. */
export function canRetry(state: TypedLookup): boolean {
  return state.kind === 'offline' || state.kind === 'serverDown' || state.kind === 'failed';
}

/** The `/add-drink` params for a barcode: the digits as printed, and the format when known (#14). */
export function addDrinkParams(code: string, format: string | null | undefined): { code: string; format?: string } {
  return format ? { code, format } : { code };
}
