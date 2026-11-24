import type { SignInResponse } from '@app/shared';
import { createRoute } from '@hono/zod-openapi';
import { verifyIdToken } from '../auth/idToken';
import { issueTokenPair, revokeSessionOf, rotateRefreshToken } from '../auth/refreshTokens';
import {
  RefreshRequestSchema,
  SignInRequestSchema,
  SignInResponseSchema,
  SignOutRequestSchema,
  TokenPairSchema,
} from '../schemas';
import { findOrCreateUser, loadMe } from '../services/users';
import { errorResponses, jsonBody, router } from './common';

const signIn = createRoute({
  method: 'post',
  path: '/auth/sign-in',
  tags: ['Auth'],
  summary: 'Sign in with a Google or Apple ID token',
  description: 'Verifies the provider ID token and returns our own tokens. Creates the account on first sign-in.',
  request: { body: jsonBody(SignInRequestSchema) },
  responses: {
    200: { description: 'Signed in', content: { 'application/json': { schema: SignInResponseSchema } } },
    ...errorResponses(400, 401),
  },
});

const refresh = createRoute({
  method: 'post',
  path: '/auth/refresh',
  tags: ['Auth'],
  summary: 'Exchange a refresh token for a new token pair',
  description:
    'Refresh tokens are single use. Reusing an already-used token ends the whole session (refresh_token_reused). ' +
    'The app must never refresh twice in parallel.',
  request: { body: jsonBody(RefreshRequestSchema) },
  responses: {
    200: { description: 'New tokens', content: { 'application/json': { schema: TokenPairSchema } } },
    ...errorResponses(400, 401),
  },
});

const signOut = createRoute({
  method: 'post',
  path: '/auth/sign-out',
  tags: ['Auth'],
  summary: 'End the session this refresh token belongs to',
  request: { body: jsonBody(SignOutRequestSchema) },
  responses: { 204: { description: 'Signed out (also returned for unknown tokens)' }, ...errorResponses(400) },
});

export const authRoutes = router()
  .openapi(signIn, async (c) => {
    const body = c.req.valid('json');
    const identity = await verifyIdToken(body.provider, body.idToken, c.var.deps.idTokenKeys, c.env);
    const { user, isNewUser } = await findOrCreateUser(c.var.db, body.provider, identity, body.displayName);
    const [tokens, me] = await Promise.all([
      issueTokenPair(c.var.db, c.env.JWT_SECRET, user.id),
      loadMe(c.var.db, user),
    ]);
    const response: SignInResponse = { ...tokens, user: me, isNewUser };
    return c.json(response, 200);
  })
  .openapi(refresh, async (c) => {
    const { refreshToken } = c.req.valid('json');
    return c.json(await rotateRefreshToken(c.var.db, c.env.JWT_SECRET, refreshToken), 200);
  })
  .openapi(signOut, async (c) => {
    await revokeSessionOf(c.var.db, c.req.valid('json').refreshToken);
    return c.body(null, 204);
  });
