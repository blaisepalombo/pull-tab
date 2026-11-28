import { createRoute } from '@hono/zod-openapi';
import {
  BarcodeLookupResponseSchema,
  BarcodeParamSchema,
  BarcodeQuerySchema,
  CatalogSyncQuerySchema,
  CatalogSyncResponseSchema,
  DrinkDetailResponseSchema,
  DrinkIdParamSchema,
} from '../schemas';
import { getDrinkDetail, lookupBarcode } from '../services/catalog';
import { syncCatalog } from '../services/catalogSync';
import { optionalUser } from '../auth/middleware';
import { errorResponses, router } from './common';

const sync = createRoute({
  method: 'get',
  path: '/catalog/sync',
  tags: ['Catalog'],
  summary: 'Catalog changes since a cursor',
  description:
    'Without since, pages through the whole catalog. Keep requesting with the returned cursor until hasMore is false. ' +
    'A 409 resync_required means the stored cursor is no longer valid: drop the local catalog and sync from the start.',
  request: { query: CatalogSyncQuerySchema },
  responses: {
    200: { description: 'Changes', content: { 'application/json': { schema: CatalogSyncResponseSchema } } },
    ...errorResponses(400, 409),
  },
});

const drink = createRoute({
  method: 'get',
  path: '/drinks/{id}',
  tags: ['Catalog'],
  summary: 'A drink with its brand and variants',
  middleware: [optionalUser] as const,
  request: { params: DrinkIdParamSchema },
  responses: {
    200: { description: 'The drink', content: { 'application/json': { schema: DrinkDetailResponseSchema } } },
    ...errorResponses(400, 404),
  },
});

const barcode = createRoute({
  method: 'get',
  path: '/barcodes/{code}',
  tags: ['Catalog'],
  summary: 'Look up a barcode',
  description:
    'Normalizes the code to GTIN-14. An 8-digit code without format can have two readings; both are looked up. ' +
    'A barcode the catalog lacks is looked up on Open Food Facts (only the barcode is sent), and an energy drink found there ' +
    'is added to the catalog and returned. An empty matches list means it is in neither. A signed-in caller also sees ' +
    'their own pending drinks.',
  middleware: [optionalUser] as const,
  request: { params: BarcodeParamSchema, query: BarcodeQuerySchema },
  responses: {
    200: { description: 'Lookup result', content: { 'application/json': { schema: BarcodeLookupResponseSchema } } },
    ...errorResponses(400),
  },
});

export const catalogRoutes = router()
  .openapi(sync, async (c) => {
    const { since, limit } = c.req.valid('query');
    return c.json(await syncCatalog(c.var.db, since, limit), 200);
  })
  .openapi(drink, async (c) => c.json(await getDrinkDetail(c.var.db, c.req.valid('param').id, c.var.viewerId), 200))
  .openapi(barcode, async (c) => {
    const { code } = c.req.valid('param');
    return c.json(await lookupBarcode(c.var.db, c.var.deps, code, c.req.valid('query').format, c.var.viewerId), 200);
  });
