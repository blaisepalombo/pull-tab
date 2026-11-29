/**
 * The feed (D-20, D-39): posts, newest first, paged with a cursor. Never a location, never a
 * count (D-12). Another user's pending drink (D-37) and people you've hidden never appear.
 */
import type { FeedEntry, Page } from '@app/shared';
import { and, desc, eq, lt, or, sql, type SQL } from 'drizzle-orm';
import type { Db } from '../db/client';
import { drinks, postPhotos, posts, sightings, userHides, users } from '../db/schema';
import { decodeCursor, encodeCursor } from '../lib/cursor';

interface FeedCursor {
  createdAt: string;
  id: string;
}

const isFeedCursor = (v: unknown): v is FeedCursor =>
  typeof v === 'object' && v !== null && typeof (v as FeedCursor).createdAt === 'string' && typeof (v as FeedCursor).id === 'string';

/** Posts this viewer may see: public drinks (or their own), from people they haven't hidden. */
export function postVisibleTo(viewerId: string | null): SQL {
  const drinkOk = viewerId ? or(sql`${drinks.status} <> 'pending'`, eq(posts.userId, viewerId))! : sql`${drinks.status} <> 'pending'`;
  if (!viewerId) return drinkOk;
  return and(
    drinkOk,
    sql`NOT EXISTS (SELECT 1 FROM ${userHides} WHERE ${userHides.userId} = ${viewerId} AND ${userHides.hiddenUserId} = ${posts.userId})`,
  )!;
}

const columns = {
  id: posts.id,
  userId: posts.userId,
  displayName: users.displayName,
  avatarUrl: users.avatarUrl,
  drinkId: posts.drinkId,
  createdAt: posts.createdAt,
  rating: sightings.rating,
  note: posts.note,
  photoId: postPhotos.id,
  photoWidth: postPhotos.width,
  photoHeight: postPhotos.height,
};

type Row = {
  id: string;
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  drinkId: string;
  createdAt: string;
  rating: number | null;
  note: string | null;
  photoId: string | null;
  photoWidth: number | null;
  photoHeight: number | null;
};

function toEntry(row: Row, viewerId: string | null, origin: string): FeedEntry {
  return {
    id: row.id,
    user: { id: row.userId, displayName: row.displayName, avatarUrl: row.avatarUrl },
    drinkId: row.drinkId,
    postedAt: row.createdAt,
    rating: row.rating,
    note: row.note,
    photo:
      row.photoId && row.photoWidth && row.photoHeight
        ? { url: `${origin}/photos/${row.photoId}`, width: row.photoWidth, height: row.photoHeight }
        : null,
    isMine: row.userId === viewerId,
  };
}

function baseQuery(db: Db) {
  return db
    .select(columns)
    .from(posts)
    .innerJoin(users, eq(users.id, posts.userId))
    .innerJoin(sightings, eq(sightings.id, posts.sightingId))
    .innerJoin(drinks, eq(drinks.id, posts.drinkId))
    .leftJoin(postPhotos, eq(postPhotos.id, posts.photoId));
}

export async function listFeed(db: Db, viewerId: string | null, origin: string, cursor: string | undefined, limit: number): Promise<Page<FeedEntry>> {
  const after = cursor === undefined ? undefined : decodeCursor(cursor, isFeedCursor);
  const rows = await baseQuery(db)
    .where(
      and(
        postVisibleTo(viewerId),
        after
          ? or(lt(posts.createdAt, after.createdAt), and(eq(posts.createdAt, after.createdAt), lt(posts.id, after.id)))
          : undefined,
      ),
    )
    .orderBy(desc(posts.createdAt), desc(posts.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return {
    items: page.map((r) => toEntry(r, viewerId, origin)),
    nextCursor: rows.length > limit && last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null,
  };
}

/** One post as the viewer would see it in the feed, or null when they can't. */
export async function feedEntry(db: Db, postId: string, viewerId: string | null, origin: string): Promise<FeedEntry | null> {
  const [row] = await baseQuery(db).where(and(eq(posts.id, postId), postVisibleTo(viewerId))).limit(1);
  return row ? toEntry(row, viewerId, origin) : null;
}
