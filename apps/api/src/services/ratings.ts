/**
 * Ratings per log (D-35): each log of a drink can carry its own rating and note. The drink's
 * average is computed on read and is never shown with a count (D-12). The phone may send a
 * rating long after pressing Save (offline), so the newest `ratedAt` wins, never the newest request.
 */
import type { CollectionEntry, RatedLog, RateLogResult } from '@app/shared';
import { and, desc, eq, isNotNull, lt, or, sql, type SQL } from 'drizzle-orm';
import type { Db } from '../db/client';
import { toCollectionEntry } from '../db/mappers';
import { collection, sightings } from '../db/schema';
import { decodeCursor, encodeCursor } from '../lib/cursor';
import { ApiProblem } from '../lib/errors';
import { nowIso } from '../lib/time';

/**
 * Correlates a subquery on sightings (`s`) with the outer `collection` row. Written out in full:
 * Drizzle renders `${collection.userId}` unqualified in a select, which would bind to `s` instead.
 */
const SAME_ROW = sql.raw('s.user_id = "collection"."user_id" AND s.drink_id = "collection"."drink_id"');

/** The mean of a user's rated logs of a drink, to one decimal, as a SQL expression on `collection`. */
export const averageRatingSql: SQL<number | null> = sql<number | null>`(
  SELECT round(avg(s.rating), 1) FROM ${sightings} AS s WHERE ${SAME_ROW} AND s.rating IS NOT NULL
)`;

/** The user's most recent log of the drink as JSON, for "Rate your last log" on any phone. */
export const lastLogSql: SQL<string | null> = sql<string | null>`(
  SELECT json_object('clientLogId', s.client_log_id, 'seenAt', s.seen_at, 'rating', s.rating, 'note', s.note, 'ratedAt', s.rated_at)
  FROM ${sightings} AS s WHERE ${SAME_ROW}
  ORDER BY s.seen_at DESC, s.id DESC LIMIT 1
)`;

/** The columns that make a collection row a full `CollectionEntry`. */
export const entryColumns = { row: collection, averageRating: averageRatingSql, lastLog: lastLogSql };

export async function loadEntry(db: Db, userId: string, drinkId: string): Promise<CollectionEntry | null> {
  const [row] = await db
    .select(entryColumns)
    .from(collection)
    .where(and(eq(collection.userId, userId), eq(collection.drinkId, drinkId)));
  return row ? toCollectionEntry(row.row, row.averageRating, row.lastLog) : null;
}

async function findLog(db: Db, userId: string, clientLogId: string) {
  const log = await db.query.sightings.findFirst({
    where: and(eq(sightings.userId, userId), eq(sightings.clientLogId, clientLogId)),
  });
  if (!log) throw new ApiProblem(404, 'log_not_found', 'This log has not reached the server yet.');
  return log;
}

function toRatedLog(row: typeof sightings.$inferSelect): RatedLog | null {
  if (row.rating === null || row.ratedAt === null) return null;
  return { clientLogId: row.clientLogId, drinkId: row.drinkId, seenAt: row.seenAt, rating: row.rating, note: row.note, ratedAt: row.ratedAt };
}

export interface RatingChange {
  rating: number | null;
  note: string | null;
  ratedAt: string;
}

/**
 * Sets (or, with a null rating, clears) one log's rating. A change older than the one stored is
 * ignored. The collection row's `updatedAt` moves, so the next sync brings the new average.
 */
export async function setLogRating(db: Db, userId: string, clientLogId: string, change: RatingChange): Promise<RateLogResult> {
  const log = await findLog(db, userId, clientLogId);
  const ratedAt = new Date(change.ratedAt).toISOString();
  const note = change.rating === null ? null : change.note?.trim() || null;
  // One batch = one transaction. The newest ratedAt wins, decided in SQL so two sends can't race.
  await db.batch([
    db
      .update(sightings)
      .set({ rating: change.rating, note, ratedAt })
      .where(and(eq(sightings.id, log.id), or(sql`${sightings.ratedAt} IS NULL`, sql`${sightings.ratedAt} <= ${ratedAt}`))),
    db
      .update(collection)
      .set({ updatedAt: nowIso() })
      .where(and(eq(collection.userId, userId), eq(collection.drinkId, log.drinkId))),
  ]);
  const after = await findLog(db, userId, clientLogId);
  const entry = await loadEntry(db, userId, log.drinkId);
  return { log: toRatedLog(after), averageRating: entry?.averageRating ?? null };
}

interface RatingsCursor {
  seenAt: string;
  id: string;
}

const isRatingsCursor = (v: unknown): v is RatingsCursor =>
  typeof v === 'object' && v !== null && typeof (v as RatingsCursor).seenAt === 'string' && typeof (v as RatingsCursor).id === 'string';

/** The user's rated logs of a drink, newest first. Unrated logs never appear (D-12). */
export async function listRatings(db: Db, userId: string, drinkId: string, cursor: string | undefined, limit: number) {
  const after = cursor === undefined ? undefined : decodeCursor(cursor, isRatingsCursor);
  const keyset = after
    ? or(lt(sightings.seenAt, after.seenAt), and(eq(sightings.seenAt, after.seenAt), lt(sightings.id, after.id)))
    : undefined;
  const rows = await db
    .select()
    .from(sightings)
    .where(and(eq(sightings.userId, userId), eq(sightings.drinkId, drinkId), isNotNull(sightings.rating), keyset))
    .orderBy(desc(sightings.seenAt), desc(sightings.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return {
    items: page.map(toRatedLog).filter((l): l is RatedLog => l !== null),
    nextCursor: rows.length > limit && last ? encodeCursor({ seenAt: last.seenAt, id: last.id } satisfies RatingsCursor) : null,
  };
}
