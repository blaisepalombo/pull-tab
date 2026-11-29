/**
 * Feed photos (D-39): uploaded before the post, stored in R2 (`pull-tab-images`) without any
 * metadata, attached to one post within an hour, and served only while a post shows them.
 */
import { POST_PHOTO_MAX_BYTES, POST_PHOTO_MAX_PIXELS, POST_PHOTO_MAX_SIDE, POST_PHOTO_MIN_SIDE, type PostPhotoUpload } from '@app/shared';
import { and, eq, gt, inArray, lt, sql } from 'drizzle-orm';
import type { UserRow } from '../context';
import type { Db } from '../db/client';
import { drinks, postPhotos, posts } from '../db/schema';
import { ApiProblem } from '../lib/errors';
import { InvalidJpeg, stripJpeg } from '../lib/jpeg';
import { nowIso } from '../lib/time';

/** A photo must be attached within this long, or the sweep removes it. */
export const PHOTO_ATTACH_WINDOW_MS = 60 * 60 * 1000;
/** Photos uploaded but not yet posted, per user: enough for a retry or two, not a free image host. */
export const MAX_UNATTACHED_PHOTOS = 5;
/** Recorded on every feed photo (CLAUDE.md: provenance). The Terms grant this license. */
export const FEED_PHOTO_LICENSE = 'Pull Tab user license (Terms of Service)';

const unattached = sql`NOT EXISTS (SELECT 1 FROM ${posts} WHERE ${posts.photoId} = ${postPhotos.id})`;

const r2KeyFor = (id: string) => `feed/${id}.jpg`;

export async function uploadPostPhoto(db: Db, bucket: R2Bucket, user: UserRow, body: Uint8Array): Promise<PostPhotoUpload> {
  if (body.length > POST_PHOTO_MAX_BYTES) throw new ApiProblem(413, 'payload_too_large', 'The photo is too large.');
  const since = new Date(Date.now() - PHOTO_ATTACH_WINDOW_MS).toISOString();
  const waiting = await db
    .select({ id: postPhotos.id })
    .from(postPhotos)
    .where(and(eq(postPhotos.userId, user.id), gt(postPhotos.createdAt, since), unattached));
  if (waiting.length >= MAX_UNATTACHED_PHOTOS) {
    throw new ApiProblem(429, 'rate_limited', 'Too many photos waiting to be posted. Try again later.');
  }
  let stripped;
  try {
    stripped = stripJpeg(body);
  } catch (e) {
    if (e instanceof InvalidJpeg) throw new ApiProblem(400, 'invalid_photo', e.message);
    throw e;
  }
  const { width, height } = stripped;
  const shortest = Math.min(width, height);
  const longest = Math.max(width, height);
  if (shortest < POST_PHOTO_MIN_SIDE || longest > POST_PHOTO_MAX_SIDE || width * height > POST_PHOTO_MAX_PIXELS) {
    throw new ApiProblem(400, 'invalid_photo', `Photos are ${POST_PHOTO_MIN_SIDE} to ${POST_PHOTO_MAX_SIDE} pixels on a side.`);
  }
  const id = crypto.randomUUID();
  const key = r2KeyFor(id);
  await bucket.put(key, stripped.bytes, { httpMetadata: { contentType: 'image/jpeg' } });
  try {
    await db.insert(postPhotos).values({
      id,
      userId: user.id,
      r2Key: key,
      width,
      height,
      bytes: stripped.bytes.length,
      source: 'user',
      author: user.displayName,
      license: FEED_PHOTO_LICENSE,
      sourceUrl: null,
      createdAt: nowIso(),
    });
  } catch (e) {
    await bucket.delete(key).catch(() => undefined);
    throw e;
  }
  return { photoId: id, width, height };
}

/** The caller's photo, unattached and fresh enough to attach. */
export async function attachablePhoto(db: Db, userId: string, photoId: string) {
  const since = new Date(Date.now() - PHOTO_ATTACH_WINDOW_MS).toISOString();
  const row = await db.query.postPhotos.findFirst({
    where: and(eq(postPhotos.id, photoId), eq(postPhotos.userId, userId), gt(postPhotos.createdAt, since)),
  });
  if (!row) throw new ApiProblem(404, 'photo_not_found', 'That photo has expired or is not yours. Add it again.');
  return row;
}

/** A photo a post shows, for GET /photos/:id. Unattached photos, and photos on pending drinks, are never served. */
export async function servedPhoto(db: Db, bucket: R2Bucket, photoId: string): Promise<R2ObjectBody | null> {
  const [row] = await db
    .select({ key: postPhotos.r2Key })
    .from(postPhotos)
    .innerJoin(posts, eq(posts.photoId, postPhotos.id))
    // Like the feed: a post of a pending drink (D-37) is its owner's alone.
    .innerJoin(drinks, eq(drinks.id, posts.drinkId))
    .where(and(eq(postPhotos.id, photoId), sql`${drinks.status} <> 'pending'`))
    .limit(1);
  if (!row) return null;
  return bucket.get(row.key);
}

/** Removes photo rows and their R2 objects. R2 first: a row left behind is swept later. */
export async function removePhotos(db: Db, bucket: R2Bucket, rows: { id: string; r2Key: string }[]): Promise<void> {
  for (let i = 0; i < rows.length; i += 1000) {
    const part = rows.slice(i, i + 1000);
    await bucket.delete(part.map((r) => r.r2Key));
    for (let j = 0; j < part.length; j += 50) {
      await db.delete(postPhotos).where(inArray(postPhotos.id, part.slice(j, j + 50).map((r) => r.id)));
    }
  }
}

/** Daily: photos uploaded but never posted, and photos whose post was deleted. */
export async function sweepUnattachedPhotos(db: Db, bucket: R2Bucket, now = Date.now()): Promise<number> {
  const before = new Date(now - PHOTO_ATTACH_WINDOW_MS).toISOString();
  const rows = await db
    .select({ id: postPhotos.id, r2Key: postPhotos.r2Key })
    .from(postPhotos)
    .where(and(lt(postPhotos.createdAt, before), unattached));
  await removePhotos(db, bucket, rows);
  return rows.length;
}

/** A photo a deleted post no longer uses, removed now rather than at the next sweep. */
export async function removeDetachedPhoto(db: Db, bucket: R2Bucket, photoId: string): Promise<void> {
  const rows = await db
    .select({ id: postPhotos.id, r2Key: postPhotos.r2Key })
    .from(postPhotos)
    .where(and(eq(postPhotos.id, photoId), unattached));
  await removePhotos(db, bucket, rows);
}

