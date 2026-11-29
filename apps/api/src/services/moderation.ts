/**
 * Reports and hides (D-20, D-39). A report of a post, its note or its photo goes to the admin
 * queue (D-21, #15). Hiding someone removes their posts from your own feed only.
 */
import type { HiddenUser, Page, ReportRequest } from '@app/shared';
import { and, desc, eq, lt, or } from 'drizzle-orm';
import type { Db } from '../db/client';
import { drinks, posts, reports, userHides, users } from '../db/schema';
import { decodeCursor, encodeCursor } from '../lib/cursor';
import { ApiProblem } from '../lib/errors';
import { nowIso } from '../lib/time';
import { postVisibleTo } from './feed';

export async function reportPost(db: Db, reporterId: string, postId: string, req: ReportRequest): Promise<void> {
  const [post] = await db
    .select({ userId: posts.userId, note: posts.note, photoId: posts.photoId })
    .from(posts)
    .innerJoin(drinks, eq(drinks.id, posts.drinkId))
    .where(and(eq(posts.id, postId), postVisibleTo(reporterId)))
    .limit(1);
  if (!post) throw new ApiProblem(404, 'not_found', 'No such post.');
  if (post.userId === reporterId) throw new ApiProblem(400, 'validation_failed', "You can't report your own post. Delete it instead.");
  const target = req.target ?? 'entry';
  if ((target === 'note' && !post.note) || (target === 'photo' && !post.photoId)) {
    throw new ApiProblem(400, 'validation_failed', `This post has no ${target}.`, { target: 'Nothing to report.' });
  }
  // Reporting the same thing again changes nothing.
  await db
    .insert(reports)
    .values({ id: crypto.randomUUID(), reporterId, postId, target, reason: req.reason, comment: req.comment?.trim() || null, createdAt: nowIso() })
    .onConflictDoNothing();
}

export async function hideUser(db: Db, userId: string, hiddenUserId: string): Promise<void> {
  if (userId === hiddenUserId) throw new ApiProblem(400, 'validation_failed', "You can't hide yourself.");
  const target = await db.query.users.findFirst({ where: eq(users.id, hiddenUserId) });
  if (!target) throw new ApiProblem(404, 'not_found', 'No such user.');
  await db.insert(userHides).values({ userId, hiddenUserId, createdAt: nowIso() }).onConflictDoNothing();
}

export async function unhideUser(db: Db, userId: string, hiddenUserId: string): Promise<void> {
  await db.delete(userHides).where(and(eq(userHides.userId, userId), eq(userHides.hiddenUserId, hiddenUserId)));
}

interface HidesCursor {
  at: string;
  id: string;
}
const isHidesCursor = (v: unknown): v is HidesCursor =>
  typeof v === 'object' && v !== null && typeof (v as HidesCursor).at === 'string' && typeof (v as HidesCursor).id === 'string';

/** People you've hidden, newest first, so Profile can offer to show them again. */
export async function listHides(db: Db, userId: string, cursor: string | undefined, limit: number): Promise<Page<HiddenUser>> {
  const after = cursor === undefined ? undefined : decodeCursor(cursor, isHidesCursor);
  const rows = await db
    .select({ id: users.id, displayName: users.displayName, avatarUrl: users.avatarUrl, hiddenAt: userHides.createdAt })
    .from(userHides)
    .innerJoin(users, eq(users.id, userHides.hiddenUserId))
    .where(
      and(
        eq(userHides.userId, userId),
        after ? or(lt(userHides.createdAt, after.at), and(eq(userHides.createdAt, after.at), lt(users.id, after.id))) : undefined,
      ),
    )
    .orderBy(desc(userHides.createdAt), desc(users.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return {
    items: page.map((r) => ({ user: { id: r.id, displayName: r.displayName, avatarUrl: r.avatarUrl }, hiddenAt: r.hiddenAt })),
    nextCursor: rows.length > limit && last ? encodeCursor({ at: last.hiddenAt, id: last.id }) : null,
  };
}
