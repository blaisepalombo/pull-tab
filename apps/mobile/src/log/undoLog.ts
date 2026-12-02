import { AccessibilityInfo } from 'react-native';
import type { Services } from '../data/services';
import { logConfirmations, type LogConfirmation } from './logConfirmation';

/** `pendingRemoved`: it was your pending drink (D-37) and its last log, so its page has nothing left to show. */
export type UndoOutcome = 'removed' | 'pendingRemoved' | 'gone';

/**
 * Undo on the confirmation panel (D-41): removes that one log, on the phone at once and on the
 * server through the offline queue. Its reminder and any unsent rating go with it.
 */
export async function undoLog(s: Services, c: LogConfirmation): Promise<UndoOutcome> {
  logConfirmations.clear({ id: c.id });
  const pending = s.catalog.getSnapshot().drink(c.drinkId)?.status === 'pending';
  const result = await s.collection.undo(c.clientLogId);
  if (!result) return 'gone';
  const userId = s.collection.getSnapshot().userId;
  const pendingRemoved = pending && result.removedEntry;
  if (pendingRemoved && userId) await s.pending.remove(userId, c.drinkId);
  AccessibilityInfo.announceForAccessibility(result.removedEntry ? 'Removed from your collection' : 'Removed. Still in your collection');
  return pendingRemoved ? 'pendingRemoved' : 'removed';
}
