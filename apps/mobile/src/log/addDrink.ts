import type { Gtin14 } from '@app/shared/gtin';
import type { Id } from '@app/shared/types';
import type { Services } from '../data/services';
import { shouldAskSize } from '../scan/useScanHandler';
import { confirmLog } from './logConfirmation';
import { logDrink, remindAbout, type Logged } from './logDrink';

/**
 * The drink page's Add (D-36): logs the drink through the offline queue, then a light tap and the
 * confirmation panel with Undo (D-41). It never opens another screen, except sign-in for a guest (D-06).
 */
export async function addDrink(s: Services, drinkId: Id, now: Date, scannedGtin?: Gtin14, opts: { confirm?: boolean } = {}): Promise<Logged> {
  const result = await logDrink(s, drinkId, now, scannedGtin);
  if (opts.confirm !== false) {
    confirmAdded(s, drinkId, result, scannedGtin);
    await remindAbout(s, drinkId, result, now);
  }
  return result;
}

/**
 * The light tap and panel for an Add that landed, asking the size there when it isn't known.
 * Called later by sign-in, once back on the page.
 */
export function confirmAdded(s: Services, drinkId: Id, result: Logged, scannedGtin?: Gtin14): void {
  if ((result.outcome !== 'added' && result.outcome !== 'alreadyLogged') || !result.clientLogId) return;
  confirmLog({
    drinkId,
    clientLogId: result.clientLogId,
    kind: result.outcome === 'added' ? 'added' : 'saved',
    askSizeFor: scannedGtin && shouldAskSize(s, drinkId, scannedGtin) ? scannedGtin : null,
  });
}
