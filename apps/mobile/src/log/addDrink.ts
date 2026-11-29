import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { Gtin14 } from '@app/shared/gtin';
import type { Id } from '@app/shared/types';
import type { Services } from '../data/services';
import { toasts } from '../ui/toastStore';
import { logDrink, remindAbout, type Logged } from './logDrink';

/** The toast after an Add (D-36). Plain: no "logged", no counts. */
export function addedToastText(outcome: 'added' | 'alreadyLogged', brand: string, flavor: string): string {
  const name = [brand, flavor].filter(Boolean).join(' ');
  return outcome === 'added' ? `New to your collection · ${name}` : `Saved · ${name}`;
}

/**
 * The drink page's Add (D-36): logs the drink through the offline queue, then a light tap and a
 * two-second toast. It never opens another screen, except sign-in for a guest (D-06).
 */
export async function addDrink(
  s: Services,
  drinkId: Id,
  now: Date,
  scannedGtin?: Gtin14,
  opts: { confirm?: boolean; onPost?: (clientLogId: string) => void } = {},
): Promise<Logged> {
  const result = await logDrink(s, drinkId, now, scannedGtin);
  if (opts.confirm !== false) {
    confirmAdded(s, drinkId, result, opts.onPost);
    await remindAbout(s, drinkId, result, now);
  }
  return result;
}

/**
 * The light tap and toast for an Add that landed. Called later by sign-in, once back on the page.
 * With `onPost`, the toast offers a quiet Post for that log (D-39); ignoring it does nothing.
 */
export function confirmAdded(s: Services, drinkId: Id, result: Logged, onPost?: (clientLogId: string) => void): void {
  if (result.outcome !== 'added' && result.outcome !== 'alreadyLogged') return;
  if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  const view = s.catalog.getSnapshot();
  const drink = view.drink(drinkId);
  const logId = result.clientLogId;
  // Posting needs the server: the offline demo build has no feed to post to.
  const action = onPost && logId && s.api ? { label: 'Post', hint: 'Post this drink to the feed', onPress: () => onPost(logId) } : undefined;
  toasts.show(addedToastText(result.outcome, drink ? (view.brand(drink.brandId)?.name ?? '') : '', drink?.flavor ?? ''), action);
}
