/**
 * Removing pending drinks (D-37) that nobody has any more: their barcodes, their submission, a
 * brand only they used, and their catalog change rows. They were never public, so phones never
 * heard of them, and they must not get tombstones either: deleting the change rows after the
 * deletes keeps the ids and barcodes out of everyone's catalog sync.
 */
import { and, eq, inArray, notInArray, or } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import type { Db } from '../db/client';
import { brands, catalogChanges, collection, drinks, submissions, variants } from '../db/schema';

/** Of these drinks, the pending ones no collection holds (`exceptUserId`'s rows don't count). */
export async function unclaimedPending(db: Db, drinkIds: string[], exceptUserId?: string): Promise<string[]> {
  if (drinkIds.length === 0) return [];
  const pending = await db.select({ id: drinks.id }).from(drinks).where(and(inArray(drinks.id, drinkIds), eq(drinks.status, 'pending')));
  if (pending.length === 0) return [];
  const held = await db
    .select({ id: collection.drinkId, userId: collection.userId })
    .from(collection)
    .where(inArray(collection.drinkId, pending.map((d) => d.id)));
  const claimed = new Set(held.filter((r) => r.userId !== exceptUserId).map((r) => r.id));
  return pending.map((d) => d.id).filter((id) => !claimed.has(id));
}

/** Statements that remove these pending drinks and what only they use. Run after their collection rows are gone. */
export async function pendingRemovalStatements(db: Db, drinkIds: string[]): Promise<BatchItem<'sqlite'>[]> {
  if (drinkIds.length === 0) return [];
  const rows = await db.select({ id: drinks.id, brandId: drinks.brandId }).from(drinks).where(inArray(drinks.id, drinkIds));
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const gtins = (await db.select({ gtin: variants.gtin }).from(variants).where(inArray(variants.drinkId, ids))).map((v) => v.gtin);
  const brandIds = [...new Set(rows.map((r) => r.brandId))];
  const othersOfBrand = await db
    .select({ brandId: drinks.brandId })
    .from(drinks)
    .where(and(inArray(drinks.brandId, brandIds), notInArray(drinks.id, ids)));
  const keep = new Set(othersOfBrand.map((d) => d.brandId));
  const lonelyBrands = brandIds.filter((b) => !keep.has(b));
  const entityIds = [...ids, ...gtins, ...lonelyBrands];
  return [
    db.delete(submissions).where(and(inArray(submissions.drinkId, ids), eq(submissions.type, 'newDrink'))),
    db.delete(variants).where(inArray(variants.drinkId, ids)),
    db.delete(drinks).where(inArray(drinks.id, ids)),
    ...(lonelyBrands.length > 0 ? [db.delete(brands).where(inArray(brands.id, lonelyBrands))] : []),
    db
      .delete(catalogChanges)
      .where(
        or(
          and(eq(catalogChanges.entity, 'drink'), inArray(catalogChanges.entityId, ids)),
          gtins.length > 0 ? and(eq(catalogChanges.entity, 'variant'), inArray(catalogChanges.entityId, gtins)) : undefined,
          lonelyBrands.length > 0 ? and(eq(catalogChanges.entity, 'brand'), inArray(catalogChanges.entityId, lonelyBrands)) : undefined,
        ),
      ),
  ];
}
