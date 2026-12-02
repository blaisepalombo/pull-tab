import { computeCheckDigit, expandUpcE, gtinCandidates, hasValidCheckDigit, normalizeGtin, type Gtin14 } from '@app/shared/gtin';
import { addDrinkParams, canRetry, readTypedBarcode, typedLookupMessage, type TypedLookup } from './typedBarcode';

/** The first 8-digit code (counting up from `from`) that passes `test`. */
function eightDigit(test: (code: string) => boolean, from = 0): string {
  for (let n = from; n < 100_000_000; n++) {
    const c = String(n).padStart(8, '0');
    if (test(c)) return c;
  }
  throw new Error('no code found');
}
const validUpcE = (c: string) => {
  const upcA = expandUpcE(c);
  return upcA !== null && upcA[11] === c[7];
};
const AMBIGUOUS = eightDigit((c) => gtinCandidates(c).length === 2);
const EAN8_ONLY = eightDigit((c) => hasValidCheckDigit(c) && !validUpcE(c), 20_000_000);
const UPCE_ONLY = eightDigit((c) => validUpcE(c) && !hasValidCheckDigit(c), 1);
const NEITHER = eightDigit((c) => !validUpcE(c) && !hasValidCheckDigit(c) && !/^0+$/.test(c), 1);

const UPC = '036000291452';
const UPC_GTIN = `00${UPC}` as Gtin14;
const wrongCheck = (code: string) => `${code.slice(0, -1)}${(Number(code.at(-1)) + 1) % 10}`;

describe('readTypedBarcode', () => {
  it('treats anything that is not digits as a name search', () => {
    expect(readTypedBarcode('')).toEqual({ kind: 'none' });
    expect(readTypedBarcode('   ')).toEqual({ kind: 'none' });
    expect(readTypedBarcode('halden lime')).toEqual({ kind: 'none' });
    expect(readTypedBarcode('red 2')).toEqual({ kind: 'none' });
    expect(readTypedBarcode(' - ')).toEqual({ kind: 'none' });
  });

  it('reads a UPC-A as printed, with spaces or dashes (D-03)', () => {
    const expected = { kind: 'ready', digits: UPC, format: 'upc_a', gtin: UPC_GTIN };
    expect(readTypedBarcode(UPC)).toEqual(expected);
    expect(readTypedBarcode('0 36000 29145 2')).toEqual(expected);
    expect(readTypedBarcode(' 036000-291452 ')).toEqual(expected);
  });

  it('reads a leading-zero EAN-13 as the same drink as its UPC-A', () => {
    expect(readTypedBarcode(`0${UPC}`)).toMatchObject({ kind: 'ready', format: 'ean13', gtin: UPC_GTIN });
  });

  it('reads 14 digits as a GTIN-14', () => {
    expect(readTypedBarcode(`10${UPC.slice(0, 11)}${computeCheckDigit(`10${UPC.slice(0, 11)}`)}`)).toMatchObject({ kind: 'ready', format: 'gtin14' });
    expect(readTypedBarcode(UPC_GTIN)).toMatchObject({ kind: 'ready', format: 'gtin14', gtin: UPC_GTIN });
  });

  it('refuses a wrong check digit', () => {
    expect(readTypedBarcode(wrongCheck(UPC))).toEqual({ kind: 'invalid', digits: wrongCheck(UPC), reason: 'checkDigit' });
    expect(readTypedBarcode(wrongCheck(`0${UPC}`))).toMatchObject({ kind: 'invalid', reason: 'checkDigit' });
  });

  it('refuses all zeros', () => {
    expect(readTypedBarcode('000000000000')).toMatchObject({ kind: 'invalid', reason: 'checkDigit' });
    expect(readTypedBarcode('00000000')).toMatchObject({ kind: 'invalid', reason: 'checkDigit' });
  });

  it('waits for more digits under 8 and between 9 and 11', () => {
    for (const d of ['0', '0360', '0360002', '036000291', '03600029145']) {
      expect(readTypedBarcode(d)).toEqual({ kind: 'partial', digits: d });
    }
  });

  it('refuses more than 14 digits', () => {
    expect(readTypedBarcode(`0${UPC_GTIN}`)).toMatchObject({ kind: 'invalid', reason: 'length' });
  });

  it('reads an 8-digit code valid only as EAN-8 as EAN-8', () => {
    expect(readTypedBarcode(EAN8_ONLY)).toEqual({ kind: 'ready', digits: EAN8_ONLY, format: 'ean8', gtin: `000000${EAN8_ONLY}` });
  });

  it('reads an 8-digit code valid only as UPC-E as UPC-E', () => {
    expect(readTypedBarcode(UPCE_ONLY)).toEqual({ kind: 'ready', digits: UPCE_ONLY, format: 'upc_e', gtin: `00${expandUpcE(UPCE_ONLY)}` });
  });

  it('reads an 8-digit code valid both ways as UPC-E, the US reading (D-42)', () => {
    const upcE = normalizeGtin(AMBIGUOUS, 'upc_e');
    expect(upcE.ok).toBe(true);
    expect(readTypedBarcode(AMBIGUOUS)).toEqual({ kind: 'ready', digits: AMBIGUOUS, format: 'upc_e', gtin: upcE.ok ? upcE.gtin : null });
    // And the GTIN is one of the two readings a scan would try.
    expect(gtinCandidates(AMBIGUOUS)).toContain(upcE.ok ? upcE.gtin : null);
  });

  it('refuses an 8-digit code that is neither', () => {
    expect(readTypedBarcode(NEITHER)).toEqual({ kind: 'invalid', digits: NEITHER, reason: 'checkDigit' });
  });
});

describe('typedLookupMessage', () => {
  it.each<[TypedLookup, string | null]>([
    [{ kind: 'idle' }, null],
    [{ kind: 'found', digits: UPC, drinkId: 'd1', gtin: UPC_GTIN }, null],
    [{ kind: 'hint' }, 'Type every digit under the barcode, including the small ones at each end.'],
    [{ kind: 'invalid', reason: 'checkDigit' }, "These digits don't make a barcode. Check them against the can."],
    [{ kind: 'invalid', reason: 'length' }, "That's too many digits for a barcode."],
    [{ kind: 'looking', digits: UPC }, 'Looking it up…'],
    [{ kind: 'unknown', digits: UPC, format: 'upc_a' }, 'No drink has this barcode yet. You can add it.'],
    [{ kind: 'offline', digits: UPC }, "Couldn't reach Pull Tab to look this barcode up. Check your connection and try again."],
    [{ kind: 'serverDown', digits: UPC }, "Pull Tab isn't responding right now. Try again in a moment."],
    [{ kind: 'failed', digits: UPC }, "Couldn't look this barcode up. Try again."],
    [{ kind: 'ambiguous' }, 'This barcode matches more than one drink. Search by name instead.'],
  ])('%j', (state, message) => {
    expect(typedLookupMessage(state)).toBe(message);
  });

  it('never uses an exclamation mark (D-18)', () => {
    const states: TypedLookup[] = [{ kind: 'hint' }, { kind: 'unknown', digits: UPC, format: 'upc_a' }, { kind: 'offline', digits: UPC }];
    for (const s of states) expect(typedLookupMessage(s)).not.toMatch(/!/);
  });
});

describe('canRetry', () => {
  it('only offers Try again when the server was not reached or failed', () => {
    expect(canRetry({ kind: 'offline', digits: UPC })).toBe(true);
    expect(canRetry({ kind: 'serverDown', digits: UPC })).toBe(true);
    expect(canRetry({ kind: 'failed', digits: UPC })).toBe(true);
    expect(canRetry({ kind: 'unknown', digits: UPC, format: 'upc_a' })).toBe(false);
    expect(canRetry({ kind: 'looking', digits: UPC })).toBe(false);
  });
});

describe('addDrinkParams', () => {
  it('sends the format when there is one, so an 8-digit code can be added', () => {
    expect(addDrinkParams(AMBIGUOUS, 'upc_e')).toEqual({ code: AMBIGUOUS, format: 'upc_e' });
    expect(addDrinkParams(UPC, undefined)).toEqual({ code: UPC });
    expect(addDrinkParams(UPC, null)).toEqual({ code: UPC });
    expect(addDrinkParams(UPC, '')).toEqual({ code: UPC });
  });
});
