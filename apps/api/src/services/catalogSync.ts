/**
 * GET /catalog/sync (D-11, D-22). Pages through `catalog_changes` in seq order. A page covers
 * the seq range (since, maxSeq]; the entities are loaded with joins on that range rather than
 * `IN` lists, so page size isn't bound by D1's parameter limit. If an entity changes between the
 * two reads, its change row moves past this page's range, so a later page delivers it: nothing is
 * skipped.
 */
import type { CatalogSyncResponse, Gtin14 } from '@app/shared';
import { and, asc, eq, gt, lte, max } from 'drizzle-orm';
import type { Db } from '../db/client';
import { regionsByDrink, toBrand, toDrink, toVariant } from '../db/mappers';
import { brands, catalogChanges, catalogMeta, drinkRegions, drinks, variants } from '../db/schema';
import { decodeCursor, encodeCursor } from '../lib/cursor';
import { ApiProblem } from '../lib/errors';

const isSeq = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

/** The API always sends `catalogId`; it's optional in the shared type only for the app's bundled seed. */
export type ApiCatalogSyncResponse = CatalogSyncResponse & { catalogId: string };

export async function syncCatalog(db: Db, since: string | undefined, limit: number): Promise<ApiCatalogSyncResponse> {
  const fromSeq = since === undefined ? 0 : decodeCursor(since, isSeq);

  const [changes, [latest], [meta]] = await db.batch([
    db
      .select()
      .from(catalogChanges)
      .where(gt(catalogChanges.seq, fromSeq))
      .orderBy(asc(catalogChanges.seq))
      .limit(limit + 1),
    db.select({ seq: max(catalogChanges.seq) }).from(catalogChanges),
    db.select({ catalogId: catalogMeta.catalogId }).from(catalogMeta).limit(1),
  ]);
  if (!meta) throw new Error('catalog_meta is empty: apply migration 0003_catalog_meta.');
  // A cursor ahead of the log means the database was rebuilt; the app must start over.
  if (fromSeq > (latest?.seq ?? 0)) {
    throw new ApiProblem(409, 'resync_required', 'The catalog was rebuilt. Sync again from the start.');
  }

  const hasMore = changes.length > limit;
  const page = changes.slice(0, limit);
  const toSeq = page.at(-1)?.seq ?? fromSeq;
  const response: ApiCatalogSyncResponse = {
    brands: [],
    drinks: [],
    variants: [],
    removed: { brandIds: [], drinkIds: [], gtins: [] },
    cursor: encodeCursor(toSeq),
    hasMore,
    catalogId: meta.catalogId,
  };
  if (page.length === 0) return response;

  const inPage = (entity: 'brand' | 'drink' | 'variant') =>
    and(
      eq(catalogChanges.entity, entity),
      eq(catalogChanges.deleted, false),
      gt(catalogChanges.seq, fromSeq),
      lte(catalogChanges.seq, toSeq),
    );

  const [brandRows, drinkRows, regionRows, variantRows] = await db.batch([
    db.select({ row: brands }).from(brands).innerJoin(catalogChanges, eq(catalogChanges.entityId, brands.id)).where(inPage('brand')),
    db.select({ row: drinks }).from(drinks).innerJoin(catalogChanges, eq(catalogChanges.entityId, drinks.id)).where(inPage('drink')),
    db
      .select({ drinkId: drinkRegions.drinkId, region: drinkRegions.region })
      .from(drinkRegions)
      .innerJoin(catalogChanges, eq(catalogChanges.entityId, drinkRegions.drinkId))
      .where(inPage('drink')),
    db
      .select({ row: variants })
      .from(variants)
      .innerJoin(catalogChanges, eq(catalogChanges.entityId, variants.gtin))
      .where(inPage('variant')),
  ]);

  const regions = regionsByDrink(regionRows);
  response.brands = brandRows.map(({ row }) => toBrand(row));
  response.drinks = drinkRows.map(({ row }) => toDrink(row, regions.get(row.id) ?? []));
  response.variants = variantRows.map(({ row }) => toVariant(row));
  for (const change of page) {
    if (!change.deleted) continue;
    if (change.entity === 'brand') response.removed.brandIds.push(change.entityId);
    else if (change.entity === 'drink') response.removed.drinkIds.push(change.entityId);
    else response.removed.gtins.push(change.entityId as Gtin14);
  }
  return response;
}
