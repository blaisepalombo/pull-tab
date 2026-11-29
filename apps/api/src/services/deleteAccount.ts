/**
 * Account deletion (D-06, D-23): a hard delete. Public credits on drinks are kept but become
 * "Deleted user" (D-08), which also bumps the drinks into catalog sync. Pending submissions are
 * deleted; reviewed ones are kept without the user id or the submitter's name. Everything else
 * (identities, tokens, collection, sightings, badges, hides, reports, posts and their photo rows)
 * cascades from `users`. Feed photos leave R2 first (D-39): if that fails nothing is deleted and
 * a retry is safe, whereas the other order could leave public objects nobody can remove.
 */
import { and, eq, ne, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import { collection, drinks, postPhotos, submissions, users } from '../db/schema';
import { nowIso } from '../lib/time';
import { pendingRemovalStatements, unclaimedPending } from './pendingCleanup';

export const DELETED_USER_NAME = 'Deleted user';

export async function deleteAccount(db: Db, userId: string, bucket: R2Bucket): Promise<void> {
  const photos = await db.select({ key: postPhotos.r2Key }).from(postPhotos).where(eq(postPhotos.userId, userId));
  for (let i = 0; i < photos.length; i += 1000) await bucket.delete(photos.slice(i, i + 1000).map((p) => p.key));
  const now = nowIso();
  // Only this user's pending drinks (D-37) that nobody else has: never someone else's, even one
  // whose quick-add is still between creating the drink and logging it.
  // A join, not an id list: a collection can be longer than D1's 100 bound parameters.
  const mine = await db
    .select({ id: collection.drinkId })
    .from(collection)
    .innerJoin(drinks, eq(drinks.id, collection.drinkId))
    .where(and(eq(collection.userId, userId), eq(drinks.status, 'pending')));
  const orphaned = await unclaimedPending(db, mine.map((r) => r.id), userId);
  const removePending = await pendingRemovalStatements(db, orphaned);
  await db.batch([
    db
      .update(drinks)
      .set({ firstLoggedByUserId: null, firstLoggedByName: DELETED_USER_NAME, updatedAt: now })
      .where(eq(drinks.firstLoggedByUserId, userId)),
    db
      .update(drinks)
      .set({
        photoCreditUserId: null,
        photoCreditName: DELETED_USER_NAME,
        imageAuthor: sql`CASE WHEN ${drinks.imageSource} = 'user' THEN ${DELETED_USER_NAME} ELSE ${drinks.imageAuthor} END`,
        updatedAt: now,
      })
      .where(eq(drinks.photoCreditUserId, userId)),
    // A pending quick-add (#14) may be shared by others who merged into it, so it isn't deleted
    // here; it goes below only if nobody else has the drink.
    db.delete(submissions).where(and(eq(submissions.userId, userId), eq(submissions.status, 'pending'), ne(submissions.type, 'newDrink'))),
    db
      .update(submissions)
      .set({
        userId: null,
        payload: sql`CASE WHEN json_type(${submissions.payload}, '$.photo') = 'object'
          THEN json_set(${submissions.payload}, '$.photo.author', ${DELETED_USER_NAME})
          ELSE ${submissions.payload} END`,
      })
      .where(eq(submissions.userId, userId)),
    db.delete(users).where(eq(users.id, userId)),
    // Then those pending drinks, with what only they use. Others' merged pending drinks stay,
    // with the submission kept without this user.
    ...removePending,
  ]);
}
