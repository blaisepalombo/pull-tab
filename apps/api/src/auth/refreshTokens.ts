/**
 * Rotating refresh tokens with reuse detection (D-06, D-24). A token is 32 random bytes; only
 * its SHA-256 is stored. Each refresh revokes the presented token and issues a new one in the
 * same family. Presenting an already-revoked token means it leaked (or the app refreshed twice),
 * so the whole family is revoked and the user must sign in again.
 */
import type { TokenPair } from '@app/shared';
import { and, eq, gt, isNull } from 'drizzle-orm';
import type { Db } from '../db/client';
import { refreshTokens } from '../db/schema';
import { ApiProblem } from '../lib/errors';
import { toBase64Url } from '../lib/cursor';
import { addSeconds } from '../lib/time';
import { ACCESS_TOKEN_TTL_SECONDS, signAccessToken } from './accessToken';

export const REFRESH_TOKEN_TTL_SECONDS = 60 * 24 * 60 * 60;

export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function newRefreshToken(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

async function storeRefreshToken(db: Db, userId: string, familyId: string): Promise<string> {
  const token = newRefreshToken();
  const now = new Date();
  await db.insert(refreshTokens).values({
    tokenHash: await hashToken(token),
    userId,
    familyId,
    createdAt: now.toISOString(),
    expiresAt: addSeconds(now, REFRESH_TOKEN_TTL_SECONDS).toISOString(),
  });
  return token;
}

/** Issues an access token and a refresh token. A new family starts at every sign-in. */
export async function issueTokenPair(
  db: Db,
  jwtSecret: string,
  userId: string,
  familyId: string = crypto.randomUUID(),
): Promise<TokenPair> {
  const [accessToken, refreshToken] = await Promise.all([
    signAccessToken(userId, jwtSecret),
    storeRefreshToken(db, userId, familyId),
  ]);
  return { accessToken, expiresIn: ACCESS_TOKEN_TTL_SECONDS, refreshToken };
}

async function revokeFamily(db: Db, familyId: string, now: string): Promise<void> {
  await db
    .update(refreshTokens)
    .set({ revokedAt: now })
    .where(and(eq(refreshTokens.familyId, familyId), isNull(refreshTokens.revokedAt)));
}

export async function rotateRefreshToken(db: Db, jwtSecret: string, token: string): Promise<TokenPair> {
  const tokenHash = await hashToken(token);
  const now = new Date().toISOString();
  // Single conditional UPDATE: of two concurrent refreshes with the same token, exactly one wins.
  const [claimed] = await db
    .update(refreshTokens)
    .set({ revokedAt: now })
    .where(
      and(
        eq(refreshTokens.tokenHash, tokenHash),
        isNull(refreshTokens.revokedAt),
        gt(refreshTokens.expiresAt, now),
      ),
    )
    .returning({ userId: refreshTokens.userId, familyId: refreshTokens.familyId });
  if (claimed) return issueTokenPair(db, jwtSecret, claimed.userId, claimed.familyId);

  const existing = await db.query.refreshTokens.findFirst({ where: eq(refreshTokens.tokenHash, tokenHash) });
  if (existing?.revokedAt) {
    await revokeFamily(db, existing.familyId, now);
    throw new ApiProblem(401, 'refresh_token_reused', 'This session was ended. Sign in again.');
  }
  throw new ApiProblem(401, 'invalid_refresh_token', 'The refresh token is invalid or expired.');
}

/** Ends the session the token belongs to. Unknown tokens are ignored (no oracle). */
export async function revokeSessionOf(db: Db, token: string): Promise<void> {
  const existing = await db.query.refreshTokens.findFirst({
    where: eq(refreshTokens.tokenHash, await hashToken(token)),
  });
  if (existing) await revokeFamily(db, existing.familyId, new Date().toISOString());
}
