import { eq } from 'drizzle-orm';
import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../context';
import { users } from '../db/schema';
import { unauthorized } from '../lib/errors';
import { verifyAccessToken } from './accessToken';

/**
 * For public routes that show a signed-in user a little more (their own pending drinks, D-37):
 * sets `c.var.viewerId` from a valid access token, or null. A missing or bad token is a guest.
 */
export const optionalUser = createMiddleware<AppEnv>(async (c, next) => {
  const match = /^Bearer ([A-Za-z0-9._~+/=-]+)$/.exec(c.req.header('Authorization') ?? '');
  c.set('viewerId', match?.[1] ? await verifyAccessToken(match[1], c.env.JWT_SECRET) : null);
  await next();
});

/** Requires a valid access token for a user that still exists; sets `c.var.user`. */
export const requireUser = createMiddleware<AppEnv>(async (c, next) => {
  const header = c.req.header('Authorization') ?? '';
  const match = /^Bearer ([A-Za-z0-9._~+/=-]+)$/.exec(header);
  if (!match?.[1]) throw unauthorized();
  const userId = await verifyAccessToken(match[1], c.env.JWT_SECRET);
  if (!userId) throw unauthorized('The access token is invalid or expired.');
  const user = await c.var.db.query.users.findFirst({ where: eq(users.id, userId) });
  if (!user) throw unauthorized('The account no longer exists.');
  c.set('user', user);
  await next();
});
