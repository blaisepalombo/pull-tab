import type { UpdateMeRequest } from '@app/shared';
import { createRoute } from '@hono/zod-openapi';
import { eq } from 'drizzle-orm';
import { requireUser } from '../auth/middleware';
import { users } from '../db/schema';
import { MeSchema, UpdateMeRequestSchema } from '../schemas';
import { deleteAccount } from '../services/deleteAccount';
import { loadMe } from '../services/users';
import { bearer, errorResponses, jsonBody, router } from './common';

const getMe = createRoute({
  method: 'get',
  path: '/me',
  tags: ['Account'],
  summary: 'The signed-in user',
  security: bearer,
  middleware: [requireUser] as const,
  responses: {
    200: { description: 'Me', content: { 'application/json': { schema: MeSchema } } },
    ...errorResponses(401),
  },
});

const patchMe = createRoute({
  method: 'patch',
  path: '/me',
  tags: ['Account'],
  summary: 'Update display name, region or feed sharing',
  security: bearer,
  middleware: [requireUser] as const,
  request: { body: jsonBody(UpdateMeRequestSchema) },
  responses: {
    200: { description: 'Updated', content: { 'application/json': { schema: MeSchema } } },
    ...errorResponses(400, 401),
  },
});

const deleteMe = createRoute({
  method: 'delete',
  path: '/me',
  tags: ['Account'],
  summary: 'Delete the account and its data',
  description: 'Deletes the user, their collection, logs and sessions. Credits on drinks become "Deleted user".',
  security: bearer,
  middleware: [requireUser] as const,
  responses: { 204: { description: 'Deleted' }, ...errorResponses(401) },
});

export const meRoutes = router()
  .openapi(getMe, async (c) => c.json(await loadMe(c.var.db, c.var.user), 200))
  .openapi(patchMe, async (c) => {
    const body = c.req.valid('json');
    const changes: UpdateMeRequest = {};
    if (body.displayName !== undefined) changes.displayName = body.displayName;
    if (body.region !== undefined) changes.region = body.region;
    if (body.shareLogs !== undefined) changes.shareLogs = body.shareLogs;
    const [updated] = await c.var.db.update(users).set(changes).where(eq(users.id, c.var.user.id)).returning();
    if (!updated) throw new Error('User vanished during update.');
    return c.json(await loadMe(c.var.db, updated), 200);
  })
  .openapi(deleteMe, async (c) => {
    await deleteAccount(c.var.db, c.var.user.id);
    return c.body(null, 204);
  });
