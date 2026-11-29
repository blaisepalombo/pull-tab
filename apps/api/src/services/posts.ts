/**
 * Posts (D-39): a post is a log its owner chose to share. One post per log; posting a drink that
 * wasn't logged yet logs it in the same request; deleting a post never deletes the log. The
 * rating is the log's own (D-35); the note belongs to the post and is public.
 */
import { checkNote, normalizeNote, type CreatePostRequest, type FeedEntry } from '@app/shared';
import { and, eq, gt, ne } from 'drizzle-orm';
import type { UserRow } from '../context';
import type { Db } from '../db/client';
import { posts, sightings } from '../db/schema';
import { ApiProblem } from '../lib/errors';
import { nowIso } from '../lib/time';
import { feedEntry } from './feed';
import { logDrink } from './logDrink';
import { attachablePhoto, removeDetachedPhoto } from './postPhotos';
import { setLogRating } from './ratings';

/** One post of a drink per person per rolling day: three posts of one can would read as a count (D-12). */
export const SAME_DRINK_WINDOW_MS = 24 * 60 * 60 * 1000;

const NOTE_MESSAGES = {
  too_long: 'The note is too long.',
  link: "Notes can't contain links.",
  blocked_word: "Notes can't include that word.",
} as const;

export interface PostLimits {
  /** Counts against the log limit when the post creates its log. */
  log: () => Promise<void>;
  post: () => Promise<void>;
}

export interface CreatePostOutcome {
  entry: FeedEntry;
  /** False when this log was already posted (a resend). */
  created: boolean;
}

const findLog = (db: Db, userId: string, clientLogId: string) =>
  db.query.sightings.findFirst({ where: and(eq(sightings.userId, userId), eq(sightings.clientLogId, clientLogId)) });

async function entryOrThrow(db: Db, postId: string, user: UserRow, origin: string): Promise<FeedEntry> {
  const entry = await feedEntry(db, postId, user.id, origin);
  if (!entry) throw new Error('A post vanished right after it was written.');
  return entry;
}

export async function createPost(db: Db, user: UserRow, req: CreatePostRequest, limits: PostLimits, origin: string): Promise<CreatePostOutcome> {
  const note = normalizeNote(req.note);
  if (note) {
    const check = checkNote(note);
    if (!check.ok) throw new ApiProblem(400, 'note_not_allowed', NOTE_MESSAGES[check.problem], { note: check.problem });
  }

  // The log: the server's, or made now from what the phone sent (it may still be queued there).
  // With `log` given, logDrink also checks a resent clientLogId names the same barcode.
  if (req.log) {
    await logDrink(db, user.id, { clientLogId: req.clientLogId, barcode: req.log.barcode, format: req.log.format, seenAt: req.log.seenAt, geohash5: undefined }, limits.log);
  }
  const log = await findLog(db, user.id, req.clientLogId);
  if (!log) throw new ApiProblem(404, 'log_not_found', 'No log with this clientLogId.');

  // A resend of the same post gets the same answer. A different note or photo for a log that's
  // already posted is a new post, and this log can have only one: say so rather than drop it.
  const existing = await db.query.posts.findFirst({ where: eq(posts.sightingId, log.id) });
  if (existing) {
    if (existing.note !== note || (existing.photoId ?? null) !== (req.photoId ?? null)) {
      throw new ApiProblem(409, 'already_posted', 'You already posted this log.', { postId: existing.id });
    }
    return { entry: await entryOrThrow(db, existing.id, user, origin), created: false };
  }

  await limits.post();
  const since = new Date(Date.now() - SAME_DRINK_WINDOW_MS).toISOString();
  const recentPost = () =>
    db.query.posts.findFirst({
      where: and(eq(posts.userId, user.id), eq(posts.drinkId, log.drinkId), gt(posts.createdAt, since), ne(posts.sightingId, log.id)),
    });
  const alreadyPosted = (postId: string) =>
    new ApiProblem(409, 'already_posted', 'You posted this drink in the last day.', { postId });
  const recent = await recentPost();
  if (recent) throw alreadyPosted(recent.id);
  if (req.photoId) await attachablePhoto(db, user.id, req.photoId);

  // The once-a-day rule is part of the insert, so two posts sent at once can't both land.
  const id = crypto.randomUUID();
  let inserted: boolean;
  try {
    const result = await db.$client
      .prepare(
        `INSERT INTO posts (id, user_id, sighting_id, drink_id, note, photo_id, created_at)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7
         WHERE NOT EXISTS (SELECT 1 FROM posts WHERE user_id = ?2 AND drink_id = ?4 AND created_at > ?8 AND sighting_id <> ?3)`,
      )
      .bind(id, user.id, log.id, log.drinkId, note, req.photoId ?? null, nowIso(), since)
      .run();
    inserted = result.meta.changes > 0;
  } catch (e) {
    // Two sends at once: the other one posted this log first.
    const raced = await db.query.posts.findFirst({ where: eq(posts.sightingId, log.id) });
    if (raced) return { entry: await entryOrThrow(db, raced.id, user, origin), created: false };
    if (req.photoId && (await db.query.posts.findFirst({ where: eq(posts.photoId, req.photoId) }))) {
      throw new ApiProblem(409, 'photo_in_use', 'That photo is on another post.');
    }
    throw e;
  }
  if (!inserted) {
    const other = await recentPost();
    throw alreadyPosted(other?.id ?? '');
  }

  // Only once the post exists: a refused post leaves the log's rating alone.
  if (req.rating !== undefined && req.ratedAt !== undefined) {
    // The log's own rating, newest wins (D-35). Its private note stays as it is.
    await setLogRating(db, user.id, req.clientLogId, { rating: req.rating, note: log.note, ratedAt: req.ratedAt });
  }
  return { entry: await entryOrThrow(db, id, user, origin), created: true };
}

/** Deletes your post; the log and its rating stay. The photo goes too, now or at the next sweep. */
export async function deletePost(db: Db, bucket: R2Bucket, userId: string, postId: string, later: (work: Promise<unknown>) => void): Promise<void> {
  const [gone] = await db
    .delete(posts)
    .where(and(eq(posts.id, postId), eq(posts.userId, userId)))
    .returning({ photoId: posts.photoId });
  if (!gone) throw new ApiProblem(404, 'not_found', 'No such post.');
  if (gone.photoId) later(removeDetachedPhoto(db, bucket, gone.photoId).catch((e) => console.error('photo cleanup', e)));
}
