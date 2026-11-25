/**
 * Rotating refresh tokens with reuse detection (D-06, D-24). A token is 32 random bytes; only
 * its SHA-256 is stored. Each refresh revokes the presented token and issues a new one in the
 * same family. Presenting an already-revoked token means it leaked (or the app refreshed twice),
 * so the whole family is revoked and the user must sign in again.
 */
import type { TokenPair } from '@app/shared';
import { and, eq, isNull } from 'drizzle-orm';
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
  const nextToken = newRefreshToken();
  const nextHash = await hashToken(nextToken);
  const expiresAt = addSeconds(new Date(now), REFRESH_TOKEN_TTL_SECONDS).toISOString();
  // Claim the old token and insert its successor in one transaction. The conditional UPDATE
  // means exactly one of two concurrent refreshes wins; the INSERT runs only if that UPDATE
  // changed a row. Because both happen together, a reuse check can never revoke the family
  // between them and miss the new token.
  const d1 = db.$client;
  const [claim] = await d1.batch<{ user_id: string }>([
    d1
      .prepare(
        `UPDATE refresh_tokens SET revoked_at = ?1
         WHERE token_hash = ?2 AND revoked_at IS NULL AND expires_at > ?1
         RETURNING user_id`,
      )
      .bind(now, tokenHash),
    d1
      .prepare(
        `INSERT INTO refresh_tokens (token_hash, user_id, family_id, created_at, expires_at, revoked_at)
         SELECT ?1, user_id, family_id, ?2, ?3, NULL FROM refresh_tokens
         WHERE token_hash = ?4 AND revoked_at = ?2 AND changes() = 1`,
      )
      .bind(nextHash, now, expiresAt, tokenHash),
  ]);
  const userId = claim?.results[0]?.user_id;
  if (userId) {
    const accessToken = await signAccessToken(userId, jwtSecret);
    return { accessToken, expiresIn: ACCESS_TOKEN_TTL_SECONDS, refreshToken: nextToken };
  }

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
