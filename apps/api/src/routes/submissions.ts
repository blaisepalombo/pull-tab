import { createRoute } from '@hono/zod-openapi';
import { requireUser } from '../auth/middleware';
import { ApiProblem } from '../lib/errors';
import { NewDrinkRequestSchema, NewDrinkResponseSchema, PendingDrinkPageSchema, PendingDrinksQuerySchema } from '../schemas';
import { submitNewDrink } from '../services/newDrink';
import { listPendingDrinks } from '../services/pendingDrinks';
import { bearer, errorResponses, jsonBody, router } from './common';

const newDrinkRoute = createRoute({
  method: 'post',
  path: '/submissions/new-drink',
  tags: ['Submissions'],
  summary: 'Add a drink the catalog does not have',
  description:
    'For a barcode the catalog and Open Food Facts lack (#14). The drink is logged at once as a pending drink, visible only ' +
    'to users who have it, and a newDrink submission goes to review. The same barcode from another user joins it (merged: ' +
    'true). Resending the same clientLogId returns the first result with 200. 409 barcode_in_catalog: open it from a scan. ' +
    '409 ambiguous_barcode: send its format. 429: back off.',
  security: bearer,
  middleware: [requireUser] as const,
  request: { body: jsonBody(NewDrinkRequestSchema) },
  responses: {
    201: { description: 'Added and logged', content: { 'application/json': { schema: NewDrinkResponseSchema } } },
    200: { description: 'Already added (same clientLogId)', content: { 'application/json': { schema: NewDrinkResponseSchema } } },
    ...errorResponses(400, 401, 404, 409, 429),
  },
});

const pendingRoute = createRoute({
  method: 'get',
  path: '/me/pending-drinks',
  tags: ['Submissions'],
  summary: 'Your pending drinks',
  description: 'Pending drinks in your collection, with their brand and barcodes. Catalog sync never includes them.',
  security: bearer,
  middleware: [requireUser] as const,
  request: { query: PendingDrinksQuerySchema },
  responses: {
    200: { description: 'A page of pending drinks', content: { 'application/json': { schema: PendingDrinkPageSchema } } },
    ...errorResponses(400, 401),
  },
});

export const submissionRoutes = router()
  .openapi(newDrinkRoute, async (c) => {
    const user = c.var.user;
    const body = c.req.valid('json');
    // Quick-adds count against the same per-user limit as logs (D-08).
    const checkRateLimit = async () => {
      if (!(await c.var.deps.logRateLimiter(c.env, user.id))) {
        c.header('Retry-After', '60');
        throw new ApiProblem(429, 'rate_limited', 'Too many logs. Try again in a minute.');
      }
    };
    const { body: result, created } = await submitNewDrink(
      c.var.db,
      user,
      {
        clientLogId: body.clientLogId,
        barcode: body.barcode,
        format: body.format,
        seenAt: body.seenAt,
        brandId: body.brandId,
        brandName: body.brandName,
        flavor: body.flavor,
        sizeMl: body.sizeMl,
        sugarFree: body.sugarFree,
        caffeineMg: body.caffeineMg ?? null,
        sugarG: body.sugarG ?? null,
      },
      checkRateLimit,
    );
    return created ? c.json(result, 201) : c.json(result, 200);
  })
  .openapi(pendingRoute, async (c) => {
    const { cursor, limit } = c.req.valid('query');
    return c.json(await listPendingDrinks(c.var.db, c.var.user.id, cursor, limit), 200);
  });
