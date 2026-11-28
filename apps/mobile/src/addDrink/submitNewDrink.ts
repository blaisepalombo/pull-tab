import type { NewDrinkRequest, NewDrinkResponse } from '@app/shared';
import { ApiFailure, NetworkFailure } from '../data/api/ApiClient';
import type { Services } from '../data/services';
import { addedToastText } from '../log/addDrink';
import { remindAbout } from '../log/logDrink';
import { toasts } from '../ui/toastStore';

export interface NewDrinkForm {
  /** The barcode as scanned. */
  code: string;
  /** An existing brand picked from the list, or null for a typed new one. */
  brandId: string | null;
  brandName: string;
  flavor: string;
  /** Null for "Not sure" (D-30). */
  sizeMl: number | null;
  sugarFree: boolean;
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
  | { kind: 'failed' };

/** A form that can be sent: a brand and a flavor, trimmed. */
export function canSubmit(form: Pick<NewDrinkForm, 'brandId' | 'brandName' | 'flavor'>): boolean {
  return (form.brandId !== null || form.brandName.trim().length > 0) && form.flavor.trim().length > 0;
}

/**
 * Quick-add (#14, D-37): sends the drink, then shows it at once as a pending drink in your
 * collection with the usual toast, and a reminder to rate it (D-35). Needs the server, since a
 * new drink can't be made up on the phone alone.
 */
export async function submitNewDrink(s: Services, form: NewDrinkForm, now: Date, newId: () => string): Promise<NewDrinkResult> {
  const session = s.auth.getSnapshot();
  if (!session) return { kind: 'needsSignIn' };
  if (!s.api) return { kind: 'noServer' };
  const clientLogId = newId();
  const body: NewDrinkRequest = {
    clientLogId,
    barcode: form.code,
    seenAt: now.toISOString(),
    ...(form.brandId ? { brandId: form.brandId } : { brandName: form.brandName.trim() }),
    flavor: form.flavor.trim(),
    sizeMl: form.sizeMl,
    sugarFree: form.sugarFree,
  };
  let res: NewDrinkResponse;
  try {
    res = await s.api.request<NewDrinkResponse>('POST', '/submissions/new-drink', { auth: true, body });
  } catch (e) {
    if (e instanceof NetworkFailure) return { kind: 'offline' };
    if (e instanceof ApiFailure && e.code === 'barcode_in_catalog') return { kind: 'inCatalog' };
    return { kind: 'failed' };
  }
  const userId = session.user.id;
  await s.pending.add(userId, { drink: res.drink, brand: res.brand, variants: [res.variant] }, form.photoUri);
  await s.collection.setUser(userId);
  await s.collection.recordServerLog(userId, res.log.entry, clientLogId, body.seenAt);
  toasts.show(addedToastText(res.log.addedToCollection ? 'added' : 'alreadyLogged', res.brand.name, res.drink.flavor));
  await remindAbout(s, res.drink.id, { outcome: 'added', clientLogId }, now);
  return { kind: 'added', drinkId: res.drink.id };
}
