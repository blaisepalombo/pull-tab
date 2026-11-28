/**
 * POST /collection: log a drink (D-04, D-11). Always records a sighting; adds a collection row
 * when the drink is new to the user. Idempotent on (user, clientLogId), so the app can resend
 * queued offline logs safely. Logging never sets "first logged by" credit, which requires an
 * approved photo (D-08).
 */
import type { BarcodeFormat, Gtin14, LogResult } from '@app/shared';
import { and, eq, inArray, or } from 'drizzle-orm';
import type { Db } from '../db/client';
import { toSighting } from '../db/mappers';
import { collection, drinks, sightings, variants } from '../db/schema';
import { ApiProblem } from '../lib/errors';
import { nowIso } from '../lib/time';
import { barcodeCandidates } from './catalog';
import { drinkVisibleTo } from './visibility';
import { loadEntry } from './ratings';

export interface LogInput {
  clientLogId: string;
  barcode: string;
  format: BarcodeFormat | undefined;
  seenAt: string;
  geohash5: string | undefined;
}

export interface LogOutcome {
  result: LogResult;
  /** False when this request repeated an earlier clientLogId. */
  created: boolean;
}

async function findSighting(db: Db, userId: string, clientLogId: string) {
  return db.query.sightings.findFirst({
    where: and(eq(sightings.userId, userId), eq(sightings.clientLogId, clientLogId)),
  });
}

/** Rebuilds the result of an earlier log with the same clientLogId. */
async function replay(
  db: Db,
  userId: string,
  sighting: typeof sightings.$inferSelect,
  candidates: Gtin14[],
): Promise<LogOutcome> {
  if (!candidates.includes(sighting.gtin as Gtin14)) {
    throw new ApiProblem(409, 'client_log_id_conflict', 'This clientLogId was already used for a different barcode.');
  }
  const entry = await loadEntry(db, userId, sighting.drinkId);
  if (!entry) throw new Error('Collection row missing for an existing sighting.');
  return {
    created: false,
    result: {
      entry,
      sighting: toSighting(sighting),
      addedToCollection: sighting.createdCollection,
      newBadges: [],
    },
  };
}

/**
 * The one variant a barcode names: 404 if none, 409 if an 8-digit code names two drinks. A pending
 * drink's barcode (D-37) counts only for users who have that drink, or for `allowDrinkId`: the
 * quick-add that is creating it right now.
 */
export async function resolveVariant(db: Db, candidates: Gtin14[], viewerId: string | null = null, allowDrinkId?: string) {
  const visible = allowDrinkId ? or(drinkVisibleTo(viewerId), eq(drinks.id, allowDrinkId)) : drinkVisibleTo(viewerId);
  const rows = await db
    .select({ gtin: variants.gtin, drinkId: variants.drinkId })
    .from(variants)
    .innerJoin(drinks, eq(drinks.id, variants.drinkId))
    .where(and(inArray(variants.gtin, candidates), visible));
  if (rows.length === 0) {
    throw new ApiProblem(404, 'unknown_barcode', 'This barcode is not in the catalog yet.');
  }
  const drinkIds = new Set(rows.map((r) => r.drinkId));
  if (drinkIds.size > 1) {
    throw new ApiProblem(409, 'ambiguous_barcode', 'This 8-digit barcode matches more than one drink. Send its format.', {
      candidates: candidates.join(','),
    });
  }
  rows.sort((a, b) => candidates.indexOf(a.gtin as Gtin14) - candidates.indexOf(b.gtin as Gtin14));
  return rows[0]!;
}

export async function logDrink(
  db: Db,
  userId: string,
  input: LogInput,
  checkRateLimit: () => Promise<void>,
  /** The pending drink a quick-add is creating in this request (D-37); its barcode may be logged. */
  allowDrinkId?: string,
): Promise<LogOutcome> {
  const candidates = barcodeCandidates(input.barcode, input.format);

  const previous = await findSighting(db, userId, input.clientLogId);
  if (previous) return replay(db, userId, previous, candidates);
  await checkRateLimit();

  const variant = await resolveVariant(db, candidates, userId, allowDrinkId);
  const seenAt = new Date(input.seenAt).toISOString();
  const now = nowIso();
  const sightingId = crypto.randomUUID();

  // One batch = one transaction. The sighting records whether the drink was new *before* the
  // collection upsert runs. If another request already used this clientLogId, the sighting
  // insert does nothing and the upsert below repeats the same values (a no-op in effect).
  // Raw prepared statements: Drizzle can't batch an INSERT ... SELECT. All values are bound.
  const d1 = db.$client;
  await d1.batch([
    d1
      .prepare(
        `INSERT INTO sightings (id, user_id, drink_id, gtin, seen_at, geohash5, client_log_id, created_collection, created_at)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7,
           NOT EXISTS (SELECT 1 FROM collection WHERE user_id = ?2 AND drink_id = ?3), ?8
         WHERE true
         ON CONFLICT (user_id, client_log_id) DO NOTHING`,
      )
      .bind(sightingId, userId, variant.drinkId, variant.gtin, seenAt, input.geohash5 ?? null, input.clientLogId, now),
    // An offline log that arrives late but was scanned earlier moves the first-logged date back.
    d1
      .prepare(
        `INSERT INTO collection (user_id, drink_id, first_logged_at, first_variant_gtin, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT (user_id, drink_id) DO UPDATE SET
           first_variant_gtin = CASE WHEN excluded.first_logged_at < collection.first_logged_at
             THEN excluded.first_variant_gtin ELSE collection.first_variant_gtin END,
           updated_at = CASE WHEN excluded.first_logged_at < collection.first_logged_at
             THEN excluded.updated_at ELSE collection.updated_at END,
           first_logged_at = min(collection.first_logged_at, excluded.first_logged_at)`,
      )
      .bind(userId, variant.drinkId, seenAt, variant.gtin, now),
  ]);

  const sighting = await findSighting(db, userId, input.clientLogId);
  if (!sighting) throw new Error('Sighting missing after insert.');
  // Lost a race with a concurrent request carrying the same clientLogId.
  if (sighting.id !== sightingId) return replay(db, userId, sighting, candidates);

  const entry = await loadEntry(db, userId, variant.drinkId);
  if (!entry) throw new Error('Collection row missing after insert.');
  return {
    created: true,
    result: {
      entry,
      sighting: toSighting(sighting),
      addedToCollection: sighting.createdCollection,
      newBadges: [],
    },
  };
}
