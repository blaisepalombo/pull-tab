import type { AuthProvider, Me } from '@app/shared';
import { and, eq } from 'drizzle-orm';
import type { VerifiedIdentity } from '../auth/idToken';
import type { UserRow } from '../context';
import type { Db } from '../db/client';
import { toMe } from '../db/mappers';
import { authIdentities, users } from '../db/schema';
import { nowIso } from '../lib/time';

export const DEFAULT_DISPLAY_NAME = 'New user';

async function userForIdentity(db: Db, provider: AuthProvider, subject: string): Promise<UserRow | undefined> {
  const [row] = await db
    .select({ user: users })
    .from(authIdentities)
    .innerJoin(users, eq(users.id, authIdentities.userId))
    .where(and(eq(authIdentities.provider, provider), eq(authIdentities.subject, subject)))
    .limit(1);
  return row?.user;
}

/**
 * Finds the user for a verified provider identity, creating the account on first sign-in.
 * Two concurrent first sign-ins race on the identity's primary key; the loser's user row is
 * removed and both get the winner's account.
 */
export async function findOrCreateUser(
  db: Db,
  provider: AuthProvider,
  identity: VerifiedIdentity,
  requestedName: string | undefined,
): Promise<{ user: UserRow; isNewUser: boolean }> {
  const existing = await userForIdentity(db, provider, identity.subject);
  if (existing) return { user: existing, isNewUser: false };

  const now = nowIso();
  const newUser: UserRow = {
    id: crypto.randomUUID(),
    displayName: requestedName ?? identity.name?.slice(0, 40) ?? DEFAULT_DISPLAY_NAME,
    avatarUrl: identity.picture,
    region: 'US',
    shareLogs: false,
    createdAt: now,
  };
  await db.batch([
    db.insert(users).values(newUser),
    db
      .insert(authIdentities)
      .values({ provider, subject: identity.subject, userId: newUser.id, createdAt: now })
      .onConflictDoNothing(),
  ]);
  const winner = await userForIdentity(db, provider, identity.subject);
  if (!winner) throw new Error('Identity missing after sign-in insert.');
  if (winner.id !== newUser.id) {
    await db.delete(users).where(eq(users.id, newUser.id));
    return { user: winner, isNewUser: false };
  }
  return { user: winner, isNewUser: true };
}

export async function loadMe(db: Db, user: UserRow): Promise<Me> {
  const identities = await db
    .select({ provider: authIdentities.provider })
    .from(authIdentities)
    .where(eq(authIdentities.userId, user.id));
  return toMe(
    user,
    identities.map((i) => i.provider),
  );
}
