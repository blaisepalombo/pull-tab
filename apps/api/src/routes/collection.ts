import { createRoute } from '@hono/zod-openapi';
import { and, eq } from 'drizzle-orm';
import { requireUser } from '../auth/middleware';
import { toCollectionEntry } from '../db/mappers';
import { collection } from '../db/schema';
import { ApiProblem } from '../lib/errors';
import { nowIso } from '../lib/time';
import {
  CollectionEntrySchema,
  CollectionPageSchema,
  CollectionQuerySchema,
  DrinkIdPathSchema,
  LogRequestSchema,
  LogResultSchema,
  UpdateEntryRequestSchema,
} from '../schemas';
import { listCollection } from '../services/collectionList';
import { logDrink } from '../services/logDrink';
import { bearer, errorResponses, jsonBody, router } from './common';

const logRoute = createRoute({
  method: 'post',
  path: '/collection',
  tags: ['Collection'],
  summary: 'Log a drink',
  description:
    'Records a sighting and adds the drink to the collection if it is new. Resending the same clientLogId returns ' +
    'the original result with status 200 instead of logging twice. 409 ambiguous_barcode: resend with format. ' +
    '429: back off and retry after the Retry-After header.',
  security: bearer,
  middleware: [requireUser] as const,
  request: { body: jsonBody(LogRequestSchema) },
  responses: {
    201: { description: 'Logged', content: { 'application/json': { schema: LogResultSchema } } },
    200: { description: 'Already logged (same clientLogId)', content: { 'application/json': { schema: LogResultSchema } } },
    ...errorResponses(400, 401, 404, 409, 429),
  },
});

const updateRoute = createRoute({
  method: 'patch',
  path: '/collection/{drinkId}',
  tags: ['Collection'],
  summary: 'Rate a drink or edit its notes',
  security: bearer,
  middleware: [requireUser] as const,
  request: { params: DrinkIdPathSchema, body: jsonBody(UpdateEntryRequestSchema) },
  responses: {
    200: { description: 'Updated', content: { 'application/json': { schema: CollectionEntrySchema } } },
    ...errorResponses(400, 401, 404),
  },
});

const listRoute = createRoute({
  method: 'get',
  path: '/collection',
  tags: ['Collection'],
  summary: "The signed-in user's collection",
  security: bearer,
  middleware: [requireUser] as const,
  request: { query: CollectionQuerySchema },
  responses: {
    200: { description: 'A page of entries', content: { 'application/json': { schema: CollectionPageSchema } } },
    ...errorResponses(400, 401),
  },
});

export const collectionRoutes = router()
  .openapi(logRoute, async (c) => {
    const user = c.var.user;
    const body = c.req.valid('json');
    // Only new logs count against the limit; resending a queued log (same clientLogId) is free.
    const checkRateLimit = async () => {
      if (!(await c.var.deps.logRateLimiter(c.env, user.id))) {
        c.header('Retry-After', '60');
        throw new ApiProblem(429, 'rate_limited', 'Too many logs. Try again in a minute.');
      }
    };
    const { result, created } = await logDrink(
      c.var.db,
      user.id,
      {
        clientLogId: body.clientLogId,
        barcode: body.barcode,
        format: body.format,
        seenAt: body.seenAt,
        geohash5: body.geohash5,
      },
      checkRateLimit,
    );
    return created ? c.json(result, 201) : c.json(result, 200);
  })
  .openapi(updateRoute, async (c) => {
    const { drinkId } = c.req.valid('param');
    const body = c.req.valid('json');
    const changes: { rating?: number | null; notes?: string | null; updatedAt: string } = { updatedAt: nowIso() };
    if (body.rating !== undefined) changes.rating = body.rating;
    if (body.notes !== undefined) {
      const notes = body.notes?.trim() ?? '';
      changes.notes = notes.length > 0 ? notes : null;
    }
    const [row] = await c.var.db
      .update(collection)
      .set(changes)
      .where(and(eq(collection.userId, c.var.user.id), eq(collection.drinkId, drinkId)))
      .returning();
    if (!row) throw new ApiProblem(404, 'not_in_collection', 'This drink is not in your collection.');
    return c.json(toCollectionEntry(row), 200);
  })
  .openapi(listRoute, async (c) => {
    const query = c.req.valid('query');
    return c.json(
      await listCollection(c.var.db, c.var.user.id, {
        cursor: query.cursor,
        limit: query.limit,
        sort: query.sort,
        order: query.order,
      }),
      200,
    );
  });
