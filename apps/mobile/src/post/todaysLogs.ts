import type { Id } from '@app/shared/types';
import type { CollectionSnapshot } from '../data/collection/CollectionStore';

export interface TodaysLog {
  clientLogId: string;
  drinkId: Id;
  seenAt: string;
}

const sameLocalDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/**
 * Logs from today on this phone, newest first: the one-tap choices for "What are you drinking?"
 * (D-39). One per drink, the latest, since a drink is posted once a day.
 */
export function todaysLogs(collection: CollectionSnapshot, now: Date): TodaysLog[] {
  const latest = new Map<Id, TodaysLog>();
  for (const log of collection.logs.values()) {
    if (!sameLocalDay(new Date(log.seenAt), now)) continue;
    const seen = latest.get(log.drinkId);
    if (!seen || seen.seenAt < log.seenAt) latest.set(log.drinkId, { clientLogId: log.clientLogId, drinkId: log.drinkId, seenAt: log.seenAt });
  }
  return [...latest.values()].sort((a, b) => b.seenAt.localeCompare(a.seenAt));
}
