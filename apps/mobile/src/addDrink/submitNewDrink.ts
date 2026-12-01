import { NEW_DRINK_CAFFEINE_MAX_MG, NEW_DRINK_SUGAR_MAX_G, type NewDrinkRequest, type NewDrinkResponse } from '@app/shared';
import type { BarcodeFormat } from '@app/shared/gtin';
import { ApiFailure, NetworkFailure } from '../data/api/ApiClient';
import type { Services } from '../data/services';
import { confirmLog, type ConfirmationKind } from '../log/logConfirmation';
import { remindAbout } from '../log/logDrink';

export interface NewDrinkForm {
  /** The barcode as scanned, and its format when the scanner knew it (8-digit codes need it). */
  code: string;
  format: BarcodeFormat | null;
  /** An existing brand picked from the list, or null for a typed new one. */
  brandId: string | null;
  brandName: string;
  flavor: string;
  /** Null for "Not sure" (D-30). */
  sizeMl: number | null;
  sugarFree: boolean;
  /** As typed, per can. Blank is "not given" (D-30). */
  caffeine: string;
  sugar: string;
  /** A local front photo, EXIF already stripped, or null. */
  photoUri: string | null;
}

export type NewDrinkResult =
  | { kind: 'added'; drinkId: string }
  | { kind: 'needsSignIn' }
  /** The demo build has no server to add drinks to. */
  | { kind: 'noServer' }
  | { kind: 'offline' }
  /** Someone's drink went into the catalog meanwhile: scan it again. */
  | { kind: 'inCatalog' }
  /** A field the server won't take (too long), or a barcode it can't read one way. */
  | { kind: 'invalid' }
  | { kind: 'rateLimited' }
  | { kind: 'failed' };

/** The confirmation after a quick-add (D-41): someone else's pending drink you joined is said so. */
export function quickAddKind(res: Pick<NewDrinkResponse, 'merged' | 'log'>): ConfirmationKind {
  if (res.merged && res.log.addedToCollection) return 'joined';
  return res.log.addedToCollection ? 'added' : 'saved';
}

/**
 * An amount typed off the can: null when blank, the number when it's plausible, or 'invalid'.
 * A comma works as the decimal point.
 */
export function parseAmount(raw: string, max: number): number | null | 'invalid' {
  const t = raw.trim();
  if (t === '') return null;
  // One decimal point or comma, so "8." and ".5" read while typing. "1,000" isn't a decimal:
  // a comma followed by three digits is a thousands separator, and that's refused, never misread.
  if (!/^(\d+[.,]?\d*|[.,]\d+)$/.test(t) || /,\d{3}/.test(t)) return 'invalid';
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) && n <= max ? n : 'invalid';
}

export const parseCaffeine = (raw: string) => parseAmount(raw, NEW_DRINK_CAFFEINE_MAX_MG);
export const parseSugar = (raw: string) => parseAmount(raw, NEW_DRINK_SUGAR_MAX_G);

/** A form that can be sent: a brand and a flavor, and any amounts plausible. */
export function canSubmit(form: Pick<NewDrinkForm, 'brandId' | 'brandName' | 'flavor' | 'caffeine' | 'sugar'>): boolean {
  return (
    (form.brandId !== null || form.brandName.trim().length > 0) &&
    form.flavor.trim().length > 0 &&
    parseCaffeine(form.caffeine) !== 'invalid' &&
    parseSugar(form.sugar) !== 'invalid'
  );
}

/**
 * Quick-add (#14, D-37): sends the drink, then shows it at once as a pending drink in your
 * collection with the usual confirmation and Undo (D-41), and a reminder to rate it (D-35). Needs the server, since a
 * new drink can't be made up on the phone alone. `clientLogId` is made once per form, so a resend
 * (a second tap, a retry after a dropped answer) is the same quick-add, not another log.
 */
export async function submitNewDrink(s: Services, form: NewDrinkForm, now: Date, clientLogId: string): Promise<NewDrinkResult> {
  const session = s.auth.getSnapshot();
  if (!session) return { kind: 'needsSignIn' };
  if (!s.api) return { kind: 'noServer' };
  const caffeine = parseCaffeine(form.caffeine);
  const sugar = parseSugar(form.sugar);
  const body: NewDrinkRequest = {
    clientLogId,
    barcode: form.code,
    ...(form.format ? { format: form.format } : null),
    seenAt: now.toISOString(),
    ...(form.brandId ? { brandId: form.brandId } : { brandName: form.brandName.trim() }),
    flavor: form.flavor.trim(),
    sizeMl: form.sizeMl,
    sugarFree: form.sugarFree,
    caffeineMg: caffeine === 'invalid' ? null : caffeine,
    // Sugar-free with a sugar amount never goes out (the form keeps them apart too).
    sugarG: sugar === 'invalid' || (form.sugarFree && sugar !== 0) ? null : sugar,
  };
  let res: NewDrinkResponse;
  try {
    res = await s.api.request<NewDrinkResponse>('POST', '/submissions/new-drink', { auth: true, body });
  } catch (e) {
    if (e instanceof NetworkFailure) return { kind: 'offline' };
    if (e instanceof ApiFailure && e.code === 'barcode_in_catalog') return { kind: 'inCatalog' };
    if (e instanceof ApiFailure && e.code === 'rate_limited') return { kind: 'rateLimited' };
    if (e instanceof ApiFailure && (e.status === 400 || e.code === 'ambiguous_barcode')) return { kind: 'invalid' };
    return { kind: 'failed' };
  }
  const userId = session.user.id;
  await s.pending.add(userId, { drink: res.drink, brand: res.brand, variants: [res.variant] }, form.photoUri);
  await s.collection.setUser(userId);
  await s.collection.recordServerLog(userId, res.log.entry, clientLogId, body.seenAt);
  // The form asked the size already. The panel shows on the drink's page, opened next.
  confirmLog({ drinkId: res.drink.id, clientLogId, kind: quickAddKind(res), askSizeFor: null });
  await remindAbout(s, res.drink.id, { outcome: 'added', clientLogId }, now);
  return { kind: 'added', drinkId: res.drink.id };
}
