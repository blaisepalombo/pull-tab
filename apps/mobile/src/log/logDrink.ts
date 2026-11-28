import type { Gtin14 } from '@app/shared/gtin';
import type { Id } from '@app/shared/types';
import type { Services } from '../data/services';

export type LogOutcome = 'needsSignIn' | 'added' | 'alreadyLogged' | 'unknownDrink';

/**
 * Logs a drink for the signed-in user. Guests are asked to sign in first (D-06).
 * The scanner passes the barcode it read, so the log records that variant (a multipack maps
 * to its drink, D-02); search passes none and a single can is used.
 */
export async function logDrink(s: Services, drinkId: Id, now: Date, scannedGtin?: Gtin14): Promise<LogOutcome> {
  const session = s.auth.getSnapshot();
  if (!session) return 'needsSignIn';
  const variants = s.catalog.getSnapshot().variantsFor(drinkId);
  const scanned = scannedGtin && variants.find((v) => v.gtin === scannedGtin);
  // Prefer a single can; a drink only sold in packs still logs (packs map to the drink, D-02).
  const variant = scanned || (variants.find((v) => v.packCount === 1) ?? variants[0]);
  if (!variant) return 'unknownDrink';
  await s.collection.setUser(session.user.id);
  const { addedToCollection } = await s.collection.log({ drinkId, gtin: variant.gtin, seenAt: now.toISOString() });
  return addedToCollection ? 'added' : 'alreadyLogged';
}

/** Shows Profile's "Load demo collection" (D-26). Logging itself happens from Scan in every build. */
export const DEMO_LOGGING = __DEV__ || process.env.EXPO_PUBLIC_DEMO_LOGGING === '1';
