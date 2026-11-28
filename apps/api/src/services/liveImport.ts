/**
 * Live lookup of one barcode the catalog doesn't have (#14). Open Food Facts is asked for that
 * barcode; an energy drink is normalized with the pipeline's rules (`@app/shared/catalog`) and
 * added to the catalog for everyone: as a new barcode of a drink already there (same brand,
 * flavor and sugar-free), or as a new drink with a new catalog number (D-38). The D-22 triggers
 * record the change, so phones get it on their next sync. Anything else is remembered as a miss.
 */
import { fallbackColors, flavorKey, looksLikeEnergyDrink, normalizeProduct, perCan } from '@app/shared/catalog';
import type { Gtin14 } from '@app/shared/gtin';
import { and, eq, gt, inArray } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import type { AppDeps } from '../context';
import type { Db } from '../db/client';
import { brands, drinkRegions, drinks, offMisses, variants } from '../db/schema';
import { drinkIsPublic } from './visibility';
import { nowIso } from '../lib/time';
import { chooseBrand, takeCatalogNumber } from './catalogIdentity';
import { parseOffProduct } from './off';

/** A miss is asked about again after this long: OFF is edited all the time. */
export const OFF_MISS_TTL_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Every drink added live is in the region it was scanned in. */
const HOME_REGION = 'US';

export type LiveImportResult = 'imported' | 'added_barcode' | 'miss' | 'skipped';

async function recentMiss(db: Db, gtin: Gtin14): Promise<boolean> {
  const since = new Date(Date.now() - OFF_MISS_TTL_DAYS * DAY_MS).toISOString();
  const row = await db.query.offMisses.findFirst({ where: and(eq(offMisses.gtin, gtin), gt(offMisses.checkedAt, since)) });
  return !!row;
}

async function rememberMiss(db: Db, gtin: Gtin14, reason: 'not_found' | 'not_energy_drink' | 'unusable'): Promise<void> {
  await db
    .insert(offMisses)
    .values({ gtin, reason, checkedAt: nowIso() })
    .onConflictDoUpdate({ target: offMisses.gtin, set: { reason, checkedAt: nowIso() } });
}

/**
 * Tries Open Food Facts for a barcode with no catalog match. Only a single, unambiguous reading
 * is looked up, and never a barcode someone has already quick-added (it's pending review, D-37).
 * Never throws for OFF trouble: an unreachable OFF is just "not found this time" and isn't cached.
 */
export async function importFromOff(db: Db, deps: AppDeps, candidates: Gtin14[]): Promise<LiveImportResult> {
  if (candidates.length !== 1) return 'skipped';
  const gtin = candidates[0]!;
  const taken = await db.select({ gtin: variants.gtin }).from(variants).where(inArray(variants.gtin, candidates));
  if (taken.length > 0 || (await recentMiss(db, gtin))) return 'skipped';

  let raw: unknown;
  try {
    raw = await deps.offProduct(gtin);
  } catch {
    return 'skipped';
  }
  if (raw === null) {
    await rememberMiss(db, gtin, 'not_found');
    return 'miss';
  }
  const parsed = parseOffProduct(raw);
  const result = parsed ? normalizeProduct(parsed) : null;
  if (!result || result.kind !== 'ok' || !result.record.brand) {
    await rememberMiss(db, gtin, result?.kind === 'rejected' && result.reason === 'not_energy_drink' ? 'not_energy_drink' : 'unusable');
    return 'miss';
  }
  const record = result.record;
  if (!looksLikeEnergyDrink(parsed!.categories_tags, record.productName, record.caffeineMgPer100Ml)) {
    await rememberMiss(db, gtin, 'not_energy_drink');
    return 'miss';
  }
  const now = nowIso();
  const brand = await chooseBrand(db, record.brand!.name);

  const variantRow = {
    // The scanned reading, which OFF's code normalizes to as well.
    gtin,
    sizeMl: record.sizeMl,
    packCount: record.packCount,
    country: record.countries.includes(HOME_REGION) ? HOME_REGION : (record.countries[0] ?? null),
    caffeineMg: perCan(record.caffeineMgPer100Ml, record.sizeMl),
    sugarG: perCan(record.sugarGPer100Ml, record.sizeMl, 1),
    updatedAt: now,
  };

  // Another size or pack of a drink the catalog already has: one more barcode on it (D-02).
  if (!brand.isNew) {
    const siblings = await db
      .select({ id: drinks.id, flavor: drinks.flavor, sugarFree: drinks.sugarFree })
      .from(drinks)
      .where(and(eq(drinks.brandId, brand.id), inArray(drinks.status, ['active', 'discontinued'])));
    const same = siblings.find((d) => flavorKey(d.flavor) === record.flavorKey && d.sugarFree === record.sugarFree);
    if (same) {
      await db.insert(variants).values({ ...variantRow, drinkId: same.id }).onConflictDoNothing();
      return 'added_barcode';
    }
  }

  const drinkId = crypto.randomUUID();
  const colors = fallbackColors({ brandKey: brand.key, flavor: record.flavor, sugarFree: record.sugarFree });
  const regions = [...new Set([HOME_REGION, ...record.countries])];
  const catalogNumber = await takeCatalogNumber(db);
  // One batch = one transaction: brand, drink, regions, then the barcode, so the change log
  // gets them parent first. The image stays out: cans are illustrated (D-34).
  // A brand only pending drinks use was never synced (D-37). This drink makes it public, so it's
  // touched to reach phones with a new change seq, under OFF's name rather than a user's spelling.
  const brandIsPrivate =
    !brand.isNew &&
    !(await db.select({ id: drinks.id }).from(drinks).where(and(eq(drinks.brandId, brand.id), drinkIsPublic)).limit(1))[0];
  const statements: BatchItem<'sqlite'>[] = [
    ...(brand.isNew ? [db.insert(brands).values({ id: brand.id, name: brand.name, slug: brand.slug, country: null, updatedAt: now })] : []),
    ...(brandIsPrivate ? [db.update(brands).set({ name: record.brand!.name, updatedAt: now }).where(eq(brands.id, brand.id))] : []),
    db.insert(drinks).values({
      id: drinkId,
      catalogNumber,
      brandId: brand.id,
      line: null,
      flavor: record.flavor,
      sugarFree: record.sugarFree,
      limitedEdition: record.limitedEdition,
      status: 'active',
      colorPrimary: colors.primary,
      colorSecondary: colors.secondary,
      colorAccent: colors.accent,
      source: 'openfoodfacts',
      updatedAt: now,
    }),
    db.insert(drinkRegions).values(regions.map((region) => ({ drinkId, region }))),
    db.insert(variants).values({ ...variantRow, drinkId }),
  ];
  try {
    await db.batch(statements as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]);
  } catch (e) {
    // Another lookup of the same barcode imported it a moment ago: read that one.
    const raced = await db.query.variants.findFirst({ where: eq(variants.gtin, gtin) });
    if (!raced) throw e;
  }
  return 'imported';
}
