/**
 * DELETE /collection/logs/:clientLogId: Undo of one log (D-41). Idempotent and scoped to the
 * user, so a log that was never sent, was already removed or belongs to someone else all answer
 * the same and nothing leaks. The drink's collection row goes with its last log; otherwise its
 * first-logged date and barcode move to the earliest log left. The average and the last log are
 * computed on read (D-35), so they follow on their own.
 */
import { and, eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import { drinks, sightings, submissions } from '../db/schema';
import { nowIso } from '../lib/time';
import { pendingRemovalStatements, unclaimedPending } from './pendingCleanup';

export async function deleteLog(db: Db, userId: string, clientLogId: string): Promise<void> {
  const log = await db.query.sightings.findFirst({
    where: and(eq(sightings.userId, userId), eq(sightings.clientLogId, clientLogId)),
  });
  if (!log) {
    // A retry after a request that removed the log but failed before its pending drink went.
    await sweepOwnUnclaimed(db, userId);
    return;
  }

  // One batch = one transaction. Raw statements so the recompute reads the rows left after the delete.
  const d1 = db.$client;
  const remaining = 'SELECT 1 FROM sightings s WHERE s.user_id = ?1 AND s.drink_id = ?2';
  await d1.batch([
    d1.prepare('DELETE FROM sightings WHERE id = ?1 AND user_id = ?2').bind(log.id, userId),
    d1
      .prepare(
        `UPDATE collection SET
           first_logged_at = (SELECT min(s.seen_at) FROM sightings s WHERE s.user_id = ?1 AND s.drink_id = ?2),
           first_variant_gtin = (SELECT s.gtin FROM sightings s WHERE s.user_id = ?1 AND s.drink_id = ?2 ORDER BY s.seen_at, s.id LIMIT 1),
           updated_at = ?3
         WHERE user_id = ?1 AND drink_id = ?2 AND EXISTS (${remaining})`,
      )
      .bind(userId, log.drinkId, nowIso()),
    d1.prepare(`DELETE FROM collection WHERE user_id = ?1 AND drink_id = ?2 AND NOT EXISTS (${remaining})`).bind(userId, log.drinkId),
  ]);

  await removeIfUnclaimed(db, log.drinkId);
}

/**
 * A pending drink (D-37) nobody holds any more goes the way account deletion removes one: its
 * barcodes, submission, a brand only it used and its change rows, with no tombstone.
 */
async function removeIfUnclaimed(db: Db, drinkId: string): Promise<void> {
  const drink = await db.query.drinks.findFirst({ columns: { status: true }, where: eq(drinks.id, drinkId) });
  if (drink?.status !== 'pending') return;
  const orphaned = await unclaimedPending(db, [drinkId]);
  const statements = await pendingRemovalStatements(db, orphaned);
  const [first, ...rest] = statements;
  if (!first) return;
  try {
    await db.batch([first, ...rest]);
  } catch (e) {
    // Someone logged it in between: the collection row's foreign key keeps the drink for them.
    if (await stillHeld(db, drinkId)) return;
    throw e;
  }
}

/** Pending drinks this user submitted that nobody holds any more. */
async function sweepOwnUnclaimed(db: Db, userId: string): Promise<void> {
  const mine = await db
    .select({ id: submissions.drinkId })
    .from(submissions)
    .innerJoin(drinks, eq(drinks.id, submissions.drinkId))
    .where(and(eq(submissions.userId, userId), eq(submissions.type, 'newDrink'), eq(drinks.status, 'pending')));
  for (const { id } of mine) if (id) await removeIfUnclaimed(db, id);
}

async function stillHeld(db: Db, drinkId: string): Promise<boolean> {
  return (await unclaimedPending(db, [drinkId])).length === 0;
}
