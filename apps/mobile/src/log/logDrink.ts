import type { Gtin14 } from '@app/shared/gtin';
import type { Id } from '@app/shared/types';
import type { Services } from '../data/services';

export type LogOutcome = 'needsSignIn' | 'added' | 'alreadyLogged' | 'unknownDrink';

export interface Logged {
  outcome: LogOutcome;
  /** The new log, for its reminder. Null when nothing was logged. */
  clientLogId: string | null;
}

/**
 * Logs a drink for the signed-in user. Guests are asked to sign in first (D-06).
 * The scanner passes the barcode it read, so the log records that variant (a multipack maps
 * to its drink, D-02); search passes none and a single can is used.
 */
export async function logDrink(s: Services, drinkId: Id, now: Date, scannedGtin?: Gtin14): Promise<Logged> {
  const session = s.auth.getSnapshot();
  if (!session) return { outcome: 'needsSignIn', clientLogId: null };
  const variants = s.catalog.getSnapshot().variantsFor(drinkId);
  const scanned = scannedGtin && variants.find((v) => v.gtin === scannedGtin);
  // Prefer a single can; a drink only sold in packs still logs (packs map to the drink, D-02).
  const variant = scanned || (variants.find((v) => v.packCount === 1) ?? variants[0]);
  if (!variant) return { outcome: 'unknownDrink', clientLogId: null };
  await s.collection.setUser(session.user.id);
  const { addedToCollection, clientLogId } = await s.collection.log({ drinkId, gtin: variant.gtin, seenAt: now.toISOString() });
  return { outcome: addedToCollection ? 'added' : 'alreadyLogged', clientLogId };
}

/**
 * After a log is confirmed: one reminder to rate it once it's been drunk (D-35). Reminders are on
 * by default (D-36), so the first log asks the phone directly, with no pre-prompt. Called after the
 * toast, so the permission question never holds up the confirmation. Never throws.
 */
export async function remindAbout(s: Services, drinkId: Id, logged: Logged, now: Date): Promise<void> {
  if (!logged.clientLogId) return;
  if (s.reminders.shouldAsk()) await s.reminders.enable().catch(() => false);
  await s.reminders.onLogged(logged.clientLogId, now, s.catalog.getSnapshot().drink(drinkId)?.flavor, now).catch(() => undefined);
}

/** Shows Profile's "Load demo collection" (D-26). Logging itself happens with Add on the drink page (D-36). */
export const DEMO_LOGGING = __DEV__ || process.env.EXPO_PUBLIC_DEMO_LOGGING === '1';
