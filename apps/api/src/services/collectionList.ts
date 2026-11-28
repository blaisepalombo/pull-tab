/**
 * GET /collection: keyset pagination over the user's collection. The sort column comes from a
 * fixed whitelist; ties break on drink id so pages never overlap or skip.
 */
import type { CollectionEntry, CollectionSort, Page } from '@app/shared';
import { and, asc, desc, eq, gt, lt, or } from 'drizzle-orm';
import type { Db } from '../db/client';
import { toCollectionEntry } from '../db/mappers';
import { collection } from '../db/schema';
import { decodeCursor, encodeCursor } from '../lib/cursor';
import { entryColumns } from './ratings';

const SORT_COLUMNS = {
  firstLoggedAt: collection.firstLoggedAt,
  updatedAt: collection.updatedAt,
} as const satisfies Record<CollectionSort, unknown>;

interface CollectionCursor {
  sort: CollectionSort;
  order: 'asc' | 'desc';
  value: string;
  drinkId: string;
}

export interface CollectionListQuery {
  cursor: string | undefined;
  limit: number;
  sort: CollectionSort;
  order: 'asc' | 'desc';
}

export async function listCollection(db: Db, userId: string, query: CollectionListQuery): Promise<Page<CollectionEntry>> {
  const column = SORT_COLUMNS[query.sort];
  const isCursor = (v: unknown): v is CollectionCursor =>
    typeof v === 'object' &&
    v !== null &&
    'sort' in v &&
    v.sort === query.sort &&
    'order' in v &&
    v.order === query.order &&
    'value' in v &&
    typeof v.value === 'string' &&
    'drinkId' in v &&
    typeof v.drinkId === 'string';

  const after = query.cursor === undefined ? undefined : decodeCursor(query.cursor, isCursor);
  const beyond = query.order === 'desc' ? lt : gt;
  const keyset = after
    ? or(beyond(column, after.value), and(eq(column, after.value), beyond(collection.drinkId, after.drinkId)))
    : undefined;
  const direction = query.order === 'desc' ? desc : asc;

  const rows = await db
    .select(entryColumns)
    .from(collection)
    .where(and(eq(collection.userId, userId), keyset))
    .orderBy(direction(column), direction(collection.drinkId))
    .limit(query.limit + 1);

  const items = rows.slice(0, query.limit);
  const last = items.at(-1)?.row;
  const nextCursor =
    rows.length > query.limit && last
      ? encodeCursor({
          sort: query.sort,
          order: query.order,
          value: last[query.sort],
          drinkId: last.drinkId,
        } satisfies CollectionCursor)
      : null;
  return { items: items.map((i) => toCollectionEntry(i.row, i.averageRating, i.lastLog)), nextCursor };
}
