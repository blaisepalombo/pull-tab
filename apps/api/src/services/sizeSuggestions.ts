/**
 * POST /suggestions/size (#11): records one user's answer to "What size was it?" as a pending
 * correction submission. Nothing becomes official here: two agreeing users and admin review come
 * later (#14, #15), and until then the app keeps showing "Size not listed" (D-30).
 */
import type { BarcodeFormat, Gtin14, SizeSuggestionResponse } from '@app/shared';
import type { CorrectionPayload } from '@app/shared/types';
import type { Db } from '../db/client';
import { nowIso } from '../lib/time';
import { barcodeCandidates } from './catalog';
import { resolveVariant } from './logDrink';

export interface SizeSuggestionInput {
  barcode: string;
  format: BarcodeFormat | undefined;
  sizeMl: number;
}

export interface SizeSuggestionOutcome {
  result: SizeSuggestionResponse;
  /** False when this user had already suggested a size for this barcode. */
  created: boolean;
}

async function findExisting(db: Db, userId: string, gtin: Gtin14): Promise<number | null> {
  const row = await db.$client
    .prepare(
      `SELECT json_extract(payload, '$.fields.sizeMl') AS size FROM submissions
       WHERE user_id = ?1 AND type = 'correction' AND json_extract(payload, '$.gtin') = ?2
         AND json_extract(payload, '$.fields.sizeMl') IS NOT NULL`,
    )
    .bind(userId, gtin)
    .first<{ size: string }>();
  return row ? Number(row.size) : null;
}

export async function suggestSize(db: Db, userId: string, input: SizeSuggestionInput): Promise<SizeSuggestionOutcome> {
  const variant = await resolveVariant(db, barcodeCandidates(input.barcode, input.format), userId);
  const gtin = variant.gtin as Gtin14;
  const payload: CorrectionPayload = { drinkId: variant.drinkId, gtin, fields: { sizeMl: String(input.sizeMl) }, comment: null };
  // The unique index (migration 0005) turns a resend or a concurrent duplicate into a no-op.
  const inserted = await db.$client
    .prepare(
      `INSERT OR IGNORE INTO submissions (id, type, payload, status, user_id, created_at)
       VALUES (?1, 'correction', ?2, 'pending', ?3, ?4)`,
    )
    .bind(crypto.randomUUID(), JSON.stringify(payload), userId, nowIso())
    .run();
  const created = (inserted.meta.changes ?? 0) > 0;
  const sizeMl = created ? input.sizeMl : ((await findExisting(db, userId, gtin)) ?? input.sizeMl);
  return { created, result: { gtin, sizeMl, status: 'pending' } };
}
