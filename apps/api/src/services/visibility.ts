/**
 * Who can see a pending drink (D-37): only users who have it in their collection, until review
 * approves it. Every read of drinks, variants and brands goes through these, so a pending drink
 * never leaks into catalog sync, search, barcode lookups or another user's drink page.
 */
import { ne, or, sql, type SQL } from 'drizzle-orm';
import { collection, drinks } from '../db/schema';

/** True for a drink row the viewer may see. A guest (null) sees public drinks only. */
export function drinkVisibleTo(viewerId: string | null): SQL {
  const isPublic = ne(drinks.status, 'pending');
  if (!viewerId) return isPublic;
  return or(
    isPublic,
    sql`EXISTS (SELECT 1 FROM ${collection} WHERE ${collection.userId} = ${viewerId} AND ${collection.drinkId} = ${drinks.id})`,
  )!;
}

/** Public drinks only: catalog sync and anything shared. */
export const drinkIsPublic: SQL = ne(drinks.status, 'pending');

