import { createRoute } from '@hono/zod-openapi';
import { requireUser } from '../auth/middleware';
import { ApiProblem } from '../lib/errors';
import {
  ClearRatingQuerySchema,
  ClientLogIdPathSchema,
  CollectionPageSchema,
  CollectionQuerySchema,
  DrinkIdPathSchema,
  LogRequestSchema,
  LogResultSchema,
  RatedLogPageSchema,
  RateLogRequestSchema,
  RateLogResultSchema,
  RatingsQuerySchema,
} from '../schemas';
import { listCollection } from '../services/collectionList';
import { deleteLog } from '../services/deleteLog';
import { logDrink } from '../services/logDrink';
import { listRatings, setLogRating } from '../services/ratings';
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

const rateRoute = createRoute({
  method: 'put',
  path: '/collection/logs/{clientLogId}/rating',
  tags: ['Collection'],
  summary: 'Rate one log of a drink',
  description:
    'Sets the rating (1-5) and optional note of one log (D-35). The newest ratedAt wins: an older change is ignored and ' +
    'the stored rating is returned. 404 log_not_found: the log has not been sent yet; keep the rating queued.',
  security: bearer,
  middleware: [requireUser] as const,
  request: { params: ClientLogIdPathSchema, body: jsonBody(RateLogRequestSchema) },
  responses: {
    200: { description: 'The log and the new average of the drink', content: { 'application/json': { schema: RateLogResultSchema } } },
    ...errorResponses(400, 401, 404),
  },
});

const clearRatingRoute = createRoute({
  method: 'delete',
  path: '/collection/logs/{clientLogId}/rating',
  tags: ['Collection'],
  summary: 'Clear the rating of one log',
  description: 'Clears the rating and note. The newest ratedAt wins, as for PUT. 404 log_not_found: keep it queued.',
  security: bearer,
  middleware: [requireUser] as const,
  request: { params: ClientLogIdPathSchema, query: ClearRatingQuerySchema },
  responses: {
    200: { description: 'The new average of the drink', content: { 'application/json': { schema: RateLogResultSchema } } },
    ...errorResponses(400, 401, 404),
  },
});

const deleteLogRoute = createRoute({
  method: 'delete',
  path: '/collection/logs/{clientLogId}',
  tags: ['Collection'],
  summary: 'Remove one log (Undo)',
  description:
    'Removes one of your logs (D-41). Idempotent: a log that was already removed, never reached the server or is not ' +
    "yours also answers 204, so nothing about other users' logs is revealed. Removing the last log of a drink removes " +
    'it from the collection; otherwise firstLoggedAt, lastLog and averageRating move to the logs left (see the next ' +
    'GET /collection). A pending drink (D-37) nobody holds any more is removed with its submission.',
  security: bearer,
  middleware: [requireUser] as const,
  request: { params: ClientLogIdPathSchema },
  responses: {
    204: { description: 'Removed, or there was no such log of yours' },
    ...errorResponses(400, 401),
  },
});

const ratingsRoute = createRoute({
  method: 'get',
  path: '/collection/{drinkId}/ratings',
  tags: ['Collection'],
  summary: "The user's rated logs of a drink",
  description: 'Newest first. Only rated logs: unrated logs never appear, and no count is given (D-12).',
  security: bearer,
  middleware: [requireUser] as const,
  request: { params: DrinkIdPathSchema, query: RatingsQuerySchema },
  responses: {
    200: { description: 'A page of rated logs', content: { 'application/json': { schema: RatedLogPageSchema } } },
    ...errorResponses(400, 401),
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
  .openapi(rateRoute, async (c) => {
    const { clientLogId } = c.req.valid('param');
    const body = c.req.valid('json');
    return c.json(await setLogRating(c.var.db, c.var.user.id, clientLogId, { rating: body.rating, note: body.note ?? null, ratedAt: body.ratedAt }), 200);
  })
  .openapi(clearRatingRoute, async (c) => {
    const { clientLogId } = c.req.valid('param');
    const { ratedAt } = c.req.valid('query');
    return c.json(await setLogRating(c.var.db, c.var.user.id, clientLogId, { rating: null, note: null, ratedAt }), 200);
  })
  .openapi(deleteLogRoute, async (c) => {
    const { clientLogId } = c.req.valid('param');
    await deleteLog(c.var.db, c.var.user.id, clientLogId);
    return c.body(null, 204);
  })
  .openapi(ratingsRoute, async (c) => {
    const { drinkId } = c.req.valid('param');
    const { cursor, limit } = c.req.valid('query');
    return c.json(await listRatings(c.var.db, c.var.user.id, drinkId, cursor, limit), 200);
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
