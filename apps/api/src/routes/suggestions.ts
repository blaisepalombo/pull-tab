import { createRoute } from '@hono/zod-openapi';
import { requireUser } from '../auth/middleware';
import { SizeSuggestionRequestSchema, SizeSuggestionResponseSchema } from '../schemas';
import { suggestSize } from '../services/sizeSuggestions';
import { bearer, errorResponses, jsonBody, router } from './common';

const sizeRoute = createRoute({
  method: 'post',
  path: '/suggestions/size',
  tags: ['Suggestions'],
  summary: 'Suggest the size of a barcode',
  description:
    'Records the size a user read off a can whose barcode has no size, as a pending correction. Nothing becomes ' +
    'official yet. One suggestion per user and barcode: sending again returns 200 with the first answer. ' +
    '404 unknown_barcode; 409 ambiguous_barcode: resend with format.',
  security: bearer,
  middleware: [requireUser] as const,
  request: { body: jsonBody(SizeSuggestionRequestSchema) },
  responses: {
    201: { description: 'Recorded', content: { 'application/json': { schema: SizeSuggestionResponseSchema } } },
    200: { description: 'Already suggested', content: { 'application/json': { schema: SizeSuggestionResponseSchema } } },
    ...errorResponses(400, 401, 404, 409),
  },
});

export const suggestionRoutes = router().openapi(sizeRoute, async (c) => {
  const body = c.req.valid('json');
  const { result, created } = await suggestSize(c.var.db, c.var.user.id, {
    barcode: body.barcode,
    format: body.format,
    sizeMl: body.sizeMl,
  });
  return created ? c.json(result, 201) : c.json(result, 200);
});
