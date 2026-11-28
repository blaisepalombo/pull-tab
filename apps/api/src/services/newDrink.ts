/**
 * Quick-add (#14, D-37): a barcode that neither the catalog nor Open Food Facts has. It becomes a
 * pending drink, logged at once in the user's collection, and a `newDrink` submission for review
 * (#15). The same barcode from someone else joins that pending drink and its one submission; the
 * first submitter is who D-08 credits, once their photo is approved.
 */
import type { BarcodeFormat, NewDrinkPayload, NewDrinkResponse } from '@app/shared';
import { fallbackColors } from '@app/shared/catalog';
import type { Gtin14 } from '@app/shared/gtin';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import type { UserRow } from '../context';
import type { Db } from '../db/client';
import { toBrand, toDrink, toVariant } from '../db/mappers';
import { brands, drinkRegions, drinks, sightings, submissions, variants } from '../db/schema';
import { ApiProblem } from '../lib/errors';
import { nowIso } from '../lib/time';
import { barcodeCandidates } from './catalog';
import { brandById, chooseBrand, takeCatalogNumber, type BrandChoice } from './catalogIdentity';
import { logDrink } from './logDrink';

export interface NewDrinkInput {
  clientLogId: string;
  barcode: string;
  format: BarcodeFormat | undefined;
  seenAt: string;
  brandId: string | undefined;
  brandName: string | undefined;
  flavor: string;
  sizeMl: number | null;
  sugarFree: boolean;
}

export interface NewDrinkOutcome {
  body: NewDrinkResponse;
  /** False for a retry of the same clientLogId. */
  created: boolean;
}

const noLimit = async () => undefined;

async function response(db: Db, drinkId: string, gtin: string, log: NewDrinkResponse['log'], merged: boolean): Promise<NewDrinkResponse> {
  const drink = await db.query.drinks.findFirst({ where: eq(drinks.id, drinkId) });
  const variant = await db.query.variants.findFirst({ where: eq(variants.gtin, gtin) });
  if (!drink || !variant) throw new Error('Pending drink missing after quick-add.');
  const brand = await db.query.brands.findFirst({ where: eq(brands.id, drink.brandId) });
  const regions = await db.select({ region: drinkRegions.region }).from(drinkRegions).where(eq(drinkRegions.drinkId, drinkId));
  if (!brand) throw new Error('Brand missing after quick-add.');
  return { drink: toDrink(drink, regions.map((r) => r.region)), brand: toBrand(brand), variant: toVariant(variant), log, merged };
}

/** Joins someone's existing pending drink: logs it for this user and notes what they reported. */
async function merge(db: Db, user: UserRow, input: NewDrinkInput, gtin: Gtin14, drinkId: string): Promise<NewDrinkOutcome> {
  const { result, created } = await logDrink(db, user.id, { clientLogId: input.clientLogId, barcode: gtin, format: 'gtin14', seenAt: input.seenAt, geohash5: undefined }, noLimit, drinkId);
  if (created) {
    const report: NonNullable<NewDrinkPayload['alsoReported']>[number] = {
      brandName: input.brandName ?? (await brandById(db, input.brandId ?? ''))?.name ?? '',
      flavor: input.flavor,
      sizeMl: input.sizeMl,
      sugarFree: input.sugarFree,
      reportedAt: nowIso(),
    };
    // The first submitter keeps the submission; later ones add what they saw, without their id.
    await db
      .update(submissions)
      .set({ payload: sql`json_insert(${submissions.payload}, '$.alsoReported[#]', json(${JSON.stringify(report)}))` })
      .where(and(eq(submissions.drinkId, drinkId), eq(submissions.type, 'newDrink'), sql`${submissions.userId} IS NOT ${user.id}`));
  }
  return { body: await response(db, drinkId, gtin, result, true), created };
}

export async function submitNewDrink(db: Db, user: UserRow, input: NewDrinkInput, checkRateLimit: () => Promise<void>): Promise<NewDrinkOutcome> {
  const candidates = barcodeCandidates(input.barcode, input.format);
  if (candidates.length > 1) {
    throw new ApiProblem(409, 'ambiguous_barcode', 'This 8-digit barcode can be read two ways. Send its format.', { candidates: candidates.join(',') });
  }
  const gtin = candidates[0]!;

  // A retry of the same quick-add: the original result.
  const previous = await db.query.sightings.findFirst({ where: and(eq(sightings.userId, user.id), eq(sightings.clientLogId, input.clientLogId)) });
  if (previous) {
    const { result } = await logDrink(db, user.id, { clientLogId: input.clientLogId, barcode: gtin, format: 'gtin14', seenAt: input.seenAt, geohash5: undefined }, noLimit, previous.drinkId);
    const submission = await db.query.submissions.findFirst({ where: and(eq(submissions.drinkId, previous.drinkId), eq(submissions.type, 'newDrink')) });
    return { body: await response(db, previous.drinkId, previous.gtin, result, submission?.userId !== user.id), created: false };
  }
  await checkRateLimit();

  const existing = await db
    .select({ drinkId: variants.drinkId, status: drinks.status })
    .from(variants)
    .innerJoin(drinks, eq(drinks.id, variants.drinkId))
    .where(inArray(variants.gtin, candidates));
  const found = existing[0];
  if (found && found.status !== 'pending') {
    throw new ApiProblem(409, 'barcode_in_catalog', 'This barcode is already in the catalog. Scan it again to open it.');
  }
  if (found) return merge(db, user, input, gtin, found.drinkId);

  let brand: BrandChoice | null;
  if (input.brandId) {
    brand = await brandById(db, input.brandId);
    if (!brand) throw new ApiProblem(404, 'not_found', 'No brand with this id.');
  } else {
    brand = await chooseBrand(db, input.brandName ?? '');
  }

  const now = nowIso();
  const drinkId = crypto.randomUUID();
  const colors = fallbackColors({ brandKey: brand.key, flavor: input.flavor, sugarFree: input.sugarFree });
  const payload: NewDrinkPayload = {
    gtin,
    brandName: brand.name,
    flavor: input.flavor,
    sizeMl: input.sizeMl,
    sugarFree: input.sugarFree,
    photo: null,
    alsoReported: [],
  };
  const catalogNumber = await takeCatalogNumber(db);
  const statements: BatchItem<'sqlite'>[] = [
    ...(brand.isNew ? [db.insert(brands).values({ id: brand.id, name: brand.name, slug: brand.slug, country: null, updatedAt: now })] : []),
    db.insert(drinks).values({
      id: drinkId,
      catalogNumber,
      brandId: brand.id,
      line: null,
      flavor: input.flavor,
      sugarFree: input.sugarFree,
      limitedEdition: false,
      status: 'pending',
      colorPrimary: colors.primary,
      colorSecondary: colors.secondary,
      colorAccent: colors.accent,
      source: 'user',
      updatedAt: now,
    }),
    db.insert(drinkRegions).values({ drinkId, region: user.region }),
    db.insert(variants).values({ gtin, drinkId, sizeMl: input.sizeMl, packCount: 1, country: user.region, caffeineMg: null, sugarG: null, updatedAt: now }),
    db.insert(submissions).values({ id: crypto.randomUUID(), type: 'newDrink', payload: JSON.stringify(payload), status: 'pending', userId: user.id, createdAt: now, drinkId }),
  ];
  try {
    await db.batch(statements as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]);
  } catch (e) {
    // Someone added the same barcode a moment ago: join theirs instead.
    const raced = await db.query.variants.findFirst({ where: eq(variants.gtin, gtin) });
    if (!raced) throw e;
    return submitNewDrink(db, user, input, noLimit);
  }
  const { result, created } = await logDrink(db, user.id, { clientLogId: input.clientLogId, barcode: gtin, format: 'gtin14', seenAt: input.seenAt, geohash5: undefined }, noLimit, drinkId);
  return { body: await response(db, drinkId, gtin, result, false), created };
}
