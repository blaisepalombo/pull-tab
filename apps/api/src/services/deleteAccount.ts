/**
 * Account deletion (D-06, D-23): a hard delete. Public credits on drinks are kept but become
 * "Deleted user" (D-08), which also bumps the drinks into catalog sync. Pending submissions are
 * deleted; reviewed ones are kept without the user id or the submitter's name. Everything else
 * (identities, tokens, collection, sightings, badges, hides, reports) cascades from `users`.
 */
import { and, eq, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import { drinks, submissions, users } from '../db/schema';
import { nowIso } from '../lib/time';

export const DELETED_USER_NAME = 'Deleted user';

export async function deleteAccount(db: Db, userId: string): Promise<void> {
  const now = nowIso();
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
    db.delete(submissions).where(and(eq(submissions.userId, userId), eq(submissions.status, 'pending'))),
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
  ]);
}
