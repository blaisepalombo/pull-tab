/**
 * GET /me/pending-drinks (D-37): the pending drinks in your collection, with their brand and
 * barcodes, so any of your phones can show them. Catalog sync never carries them. A drink drops
 * out of this list once review approves it (then it arrives through sync) or removes it.
 */
import type { PendingDrink } from '@app/shared';
import { and, asc, eq, gt, inArray } from 'drizzle-orm';
import type { Db } from '../db/client';
import { regionsByDrink, toBrand, toDrink, toVariant } from '../db/mappers';
import { brands, collection, drinkRegions, drinks, variants } from '../db/schema';
import { decodeCursor, encodeCursor } from '../lib/cursor';

const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

export async function listPendingDrinks(db: Db, userId: string, cursor: string | undefined, limit: number) {
  const after = cursor === undefined ? undefined : decodeCursor(cursor, isId);
  const rows = await db
    .select({ drink: drinks })
    .from(drinks)
    .innerJoin(collection, and(eq(collection.drinkId, drinks.id), eq(collection.userId, userId)))
    .where(and(eq(drinks.status, 'pending'), after ? gt(drinks.id, after) : undefined))
    .orderBy(asc(drinks.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit).map((r) => r.drink);
  const ids = page.map((d) => d.id);
  if (ids.length === 0) return { items: [] as PendingDrink[], nextCursor: null };
  const [brandRows, variantRows, regionRows] = await db.batch([
    db.select().from(brands).where(inArray(brands.id, [...new Set(page.map((d) => d.brandId))])),
    db.select().from(variants).where(inArray(variants.drinkId, ids)),
    db.select().from(drinkRegions).where(inArray(drinkRegions.drinkId, ids)),
  ]);
  const regions = regionsByDrink(regionRows);
  const brandById = new Map(brandRows.map((b) => [b.id, toBrand(b)]));
  const items: PendingDrink[] = page.flatMap((d) => {
    const brand = brandById.get(d.brandId);
    return brand ? [{ drink: toDrink(d, regions.get(d.id) ?? []), brand, variants: variantRows.filter((v) => v.drinkId === d.id).map(toVariant) }] : [];
  });
  return { items, nextCursor: rows.length > limit ? encodeCursor(page.at(-1)!.id) : null };
}
