import type { Id } from '@app/shared/types';
import type { Services } from '../data/services';

export type LogOutcome = 'needsSignIn' | 'added' | 'alreadyLogged' | 'unknownDrink';

/**
 * Logs a drink for the signed-in user. Guests are asked to sign in first (D-06).
 * Milestone 4 calls this from the scanner with the scanned variant.
 */
export async function logDrink(s: Services, drinkId: Id, now: Date): Promise<LogOutcome> {
  const session = s.auth.getSnapshot();
  if (!session) return 'needsSignIn';
  const variant = s.catalog.getSnapshot().variantsFor(drinkId).find((v) => v.packCount === 1);
  if (!variant) return 'unknownDrink';
  await s.collection.setUser(session.user.id);
  const { addedToCollection } = await s.collection.log({ drinkId, gtin: variant.gtin, seenAt: now.toISOString() });
  return addedToCollection ? 'added' : 'alreadyLogged';
}

/** Manual logging from the drink page is for demos and review only until scanning lands (D-23). */
export const DEMO_LOGGING = __DEV__ || process.env.EXPO_PUBLIC_DEMO_LOGGING === '1';
