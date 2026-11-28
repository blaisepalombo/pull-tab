/**
 * Account deletion (D-06, D-23): a hard delete. Public credits on drinks are kept but become
 * "Deleted user" (D-08), which also bumps the drinks into catalog sync. Pending submissions are
 * deleted; reviewed ones are kept without the user id or the submitter's name. Everything else
 * (identities, tokens, collection, sightings, badges, hides, reports) cascades from `users`.
 */
import { and, eq, inArray, isNull, ne, notInArray, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import { brands, collection, drinks, submissions, users, variants } from '../db/schema';
import { nowIso } from '../lib/time';

export const DELETED_USER_NAME = 'Deleted user';

export async function deleteAccount(db: Db, userId: string): Promise<void> {
  const now = nowIso();
  const unclaimedPending = db
    .select({ id: drinks.id })
    .from(drinks)
    .where(and(eq(drinks.status, 'pending'), notInArray(drinks.id, db.select({ id: collection.drinkId }).from(collection))));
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
    // Pending drinks (D-37) nobody has any more, with their barcodes, submission and a brand left
    // with no drinks. Others' merged pending drinks stay, with the submission kept without this user.
    db.delete(variants).where(inArray(variants.drinkId, unclaimedPending)),
    db.delete(drinks).where(and(eq(drinks.status, 'pending'), notInArray(drinks.id, db.select({ id: collection.drinkId }).from(collection)))),
    db.delete(submissions).where(and(eq(submissions.type, 'newDrink'), eq(submissions.status, 'pending'), isNull(submissions.drinkId))),
    db.delete(brands).where(notInArray(brands.id, db.select({ id: drinks.brandId }).from(drinks))),
  ]);
}
