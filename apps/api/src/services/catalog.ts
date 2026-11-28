import {
  gtinCandidates,
  normalizeGtin,
  type BarcodeFormat,
  type BarcodeLookupResponse,
  type Drink,
  type DrinkDetailResponse,
  type Gtin14,
} from '@app/shared';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { AppDeps } from '../context';
import type { Db } from '../db/client';
import { regionsByDrink, toBrand, toDrink, toVariant } from '../db/mappers';
import { brands, drinkRegions, drinks, variants } from '../db/schema';
import { ApiProblem, notFound } from '../lib/errors';
import { importFromOff } from './liveImport';
import { drinkVisibleTo } from './visibility';

/** Loads drinks by id (at most a handful; D1 allows 100 bound parameters). */
async function drinksById(db: Db, ids: string[], viewerId: string | null): Promise<Map<string, Drink>> {
  if (ids.length === 0) return new Map();
  const [drinkRows, regionRows] = await db.batch([
    db.select().from(drinks).where(and(inArray(drinks.id, ids), drinkVisibleTo(viewerId))),
    db.select().from(drinkRegions).where(inArray(drinkRegions.drinkId, ids)),
  ]);
  const regions = regionsByDrink(regionRows);
  return new Map(drinkRows.map((row) => [row.id, toDrink(row, regions.get(row.id) ?? [])]));
}

/** A drink with its brand and barcodes. A pending drink (D-37) is only found by its collectors. */
export async function getDrinkDetail(db: Db, id: string, viewerId: string | null = null): Promise<DrinkDetailResponse> {
  const drink = (await drinksById(db, [id], viewerId)).get(id);
  if (!drink) throw notFound('No drink with this id.');
  const [brandRows, variantRows] = await db.batch([
    db.select().from(brands).where(eq(brands.id, drink.brandId)),
    db.select().from(variants).where(eq(variants.drinkId, id)).orderBy(asc(variants.sizeMl), asc(variants.gtin)),
  ]);
  const brand = brandRows[0];
  if (!brand) throw new Error(`Drink ${id} has no brand.`);
  return { drink, brand: toBrand(brand), variants: variantRows.map(toVariant) };
}

/**
 * Every GTIN-14 reading of a barcode (D-03). Throws 400 `invalid_barcode` with the reason
 * when the code can't be a GTIN at all.
 */
export function barcodeCandidates(code: string, format: BarcodeFormat | undefined): Gtin14[] {
  const candidates = gtinCandidates(code, format);
  if (candidates.length > 0) return candidates;
  const result = normalizeGtin(code, format);
  const reason = result.ok ? 'unknown' : result.reason;
  throw new ApiProblem(400, 'invalid_barcode', 'This is not a valid retail barcode.', { reason });
}

async function findMatches(db: Db, candidates: Gtin14[], viewerId: string | null) {
  const variantRows = await db.select().from(variants).where(inArray(variants.gtin, candidates));
  // Keep the order of `candidates` (EAN-8 reading first for ambiguous codes).
  variantRows.sort((a, b) => candidates.indexOf(a.gtin as Gtin14) - candidates.indexOf(b.gtin as Gtin14));
  const drinkMap = await drinksById(db, [...new Set(variantRows.map((v) => v.drinkId))], viewerId);
  return variantRows.flatMap((row) => {
    const drink = drinkMap.get(row.drinkId);
    return drink ? [{ variant: toVariant(row), drink }] : [];
  });
}

/**
 * A barcode → its drinks. On a miss, Open Food Facts is asked for that one barcode (#14): an
 * energy drink there is added to the catalog and returned like any other match.
 */
export async function lookupBarcode(
  db: Db,
  deps: AppDeps,
  code: string,
  format: BarcodeFormat | undefined,
  viewerId: string | null = null,
): Promise<BarcodeLookupResponse> {
  const candidates = barcodeCandidates(code, format);
  let matches = await findMatches(db, candidates, viewerId);
  if (matches.length === 0) {
    const imported = await importFromOff(db, deps, candidates);
    if (imported === 'imported' || imported === 'added_barcode') matches = await findMatches(db, candidates, viewerId);
  }
  return { candidates, matches };
}
