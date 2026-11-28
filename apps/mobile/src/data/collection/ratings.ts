import type { Id, IsoDateTime } from '@app/shared/types';
import type { CollectionSnapshot } from './CollectionStore';

/**
 * One of your logs of a drink, with its own rating (D-35). Kept on the phone for logs made here,
 * and for rated logs fetched from the server. Never shown as a count (D-12).
 */
export interface LogRecord {
  clientLogId: string;
  drinkId: Id;
  seenAt: IsoDateTime;
  rating: number | null;
  note: string | null;
  /** When the rating was last saved or cleared; the newest wins on the server. */
  ratedAt: IsoDateTime | null;
}

/** A rating change waiting to be sent. A null rating clears it. */
export interface PendingRating {
  clientLogId: string;
  drinkId: Id;
  rating: number | null;
  note: string | null;
  ratedAt: IsoDateTime;
}

export const RATING_MAX = 5;

const byNewest = (a: LogRecord, b: LogRecord) => Date.parse(b.seenAt) - Date.parse(a.seenAt) || b.clientLogId.localeCompare(a.clientLogId);

/** Your most recent log of a drink on this phone, rated or not. */
export function lastLog(s: CollectionSnapshot, drinkId: Id): LogRecord | undefined {
  return [...s.logs.values()].filter((l) => l.drinkId === drinkId).sort(byNewest)[0];
}

/** Rated logs of a drink, newest first. Unrated logs are never listed (D-12). */
export function ratedLogs(s: CollectionSnapshot, drinkId: Id): LogRecord[] {
  return [...s.logs.values()].filter((l) => l.drinkId === drinkId && l.rating !== null).sort(byNewest);
}

/** The mean of some ratings, to one decimal like the server, or null when there are none. */
export function meanRating(ratings: readonly number[]): number | null {
  if (ratings.length === 0) return null;
  return Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10;
}

/**
 * Your average for a drink. Worked out on the phone when every rating of the drink is here (the
 * drink was first logged here, or its ratings were fetched), so it changes on Save; otherwise the
 * server's average from the last sync.
 */
export function averageRating(s: CollectionSnapshot, drinkId: Id): number | null {
  if (s.ratingsKnown.has(drinkId)) return meanRating(ratedLogs(s, drinkId).map((l) => l.rating as number));
  return s.entries.get(drinkId)?.averageRating ?? null;
}

/** "4.2 of 5", always one decimal so the digits line up. Never with a count (D-12). */
export function formatAverage(avg: number): string {
  return `${avg.toFixed(1)} of ${RATING_MAX}`;
}
