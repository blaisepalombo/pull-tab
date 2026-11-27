/**
 * The owner's review of the contact sheet, kept in the committed `pipeline/image-review.json`:
 * - `rejected`: drinks whose processed image must not be used, with a short note. Processing marks
 *   them `owner_rejected`, so the sheet shows the veto, and upload skips them again.
 * - `approvedManifestSha256`: the SHA-256 of the exact images-us.json the owner approved
 *   (`npm run images:approve`). Upload refuses any other manifest, so reprocessing after the
 *   review can't upload an unreviewed set.
 */
import { createHash } from 'node:crypto';
import type { ImageEntry, ImageManifest } from './manifest';

export interface ImageReview {
  approvedManifestSha256: string | null;
  rejected: Record<string, string>;
}

export const EMPTY_REVIEW: ImageReview = { approvedManifestSha256: null, rejected: {} };

export function parseReview(text: string): ImageReview {
  const raw = JSON.parse(text) as Partial<ImageReview>;
  const sha = raw.approvedManifestSha256 ?? null;
  if (sha !== null && !/^[0-9a-f]{64}$/.test(sha)) throw new Error('image-review.json: approvedManifestSha256 must be a SHA-256 hex string or null');
  const rejected = raw.rejected ?? {};
  if (typeof rejected !== 'object' || Array.isArray(rejected) || !Object.values(rejected).every((v) => typeof v === 'string')) {
    throw new Error('image-review.json: rejected must map drink keys to notes');
  }
  return { approvedManifestSha256: sha, rejected };
}

export function sha256(bytes: Buffer | string): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** Marks owner-vetoed drinks as rejected: no file, no R2 key, reason `owner_rejected`. */
export function applyReview(entry: ImageEntry, review: ImageReview): ImageEntry {
  if (!(entry.drinkKey in review.rejected)) return entry;
  return { ...entry, status: 'rejected', reasons: [...new Set([...entry.reasons, 'owner_rejected' as const])], file: null, sha256: null, r2Key: null };
}

/**
 * Entries to upload. Throws unless the owner approved this exact manifest; never returns a vetoed,
 * unpassed or id-less entry.
 */
export function selectUploads(manifest: ImageManifest, manifestSha256: string, review: ImageReview): ImageEntry[] {
  if (review.approvedManifestSha256 === null) {
    throw new Error('No approved manifest: review data/images/review.html, then run npm run images:approve -w pipeline');
  }
  if (review.approvedManifestSha256 !== manifestSha256) {
    throw new Error('images-us.json changed since it was approved: review the sheet again and rerun images:approve');
  }
  return Object.values(manifest.entries).filter(
    (e) => e.status === 'passed' && e.file !== null && e.r2Key !== null && e.sha256 !== null && !(e.drinkKey in review.rejected),
  );
}
