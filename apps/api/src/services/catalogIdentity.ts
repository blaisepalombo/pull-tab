/**
 * Brands and catalog numbers for drinks the API creates (#14): live Open Food Facts imports and
 * quick-adds. Brands are matched by their normalized key, the same way the pipeline groups them,
 * so a brand typed by a user or imported live lands on the catalog's brand when it exists.
 */
import { canonicalBrand, slugify } from '@app/shared/catalog';
import { eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import { brands } from '../db/schema';

/** A brand row to use: an existing one, or a new one to insert in the same batch as the drink. */
export interface BrandChoice {
  id: string;
  name: string;
  slug: string;
  /** The normalized key, for colors and drink matching. */
  key: string;
  isNew: boolean;
}

/** The normalized key of a brand name ("Red Bull GmbH" and "red bull" both give "redbull"). */
export function brandKeyOf(name: string): string {
  return canonicalBrand(name, undefined)?.key ?? slugify(name);
}

/** The catalog's brand for a name, matched by normalized key; otherwise a new brand with a free slug. */
export async function chooseBrand(db: Db, rawName: string): Promise<BrandChoice> {
  const canonical = canonicalBrand(rawName, undefined);
  const name = canonical?.name ?? rawName.trim();
  const key = canonical?.key ?? slugify(name);
  const rows = await db.select({ id: brands.id, name: brands.name, slug: brands.slug }).from(brands);
  const match = rows.find((b) => brandKeyOf(b.name) === key);
  if (match) return { ...match, key, isNew: false };
  const taken = new Set(rows.map((b) => b.slug));
  const base = slugify(name) || 'brand';
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  return { id: crypto.randomUUID(), name, slug, key, isNew: true };
}

export async function brandById(db: Db, id: string): Promise<BrandChoice | null> {
  const row = await db.query.brands.findFirst({ where: eq(brands.id, id) });
  return row ? { id: row.id, name: row.name, slug: row.slug, key: brandKeyOf(row.name), isNew: false } : null;
}

/**
 * The next catalog number from the API's counter (D-38): 10001 and up, never reused. A number
 * taken by a drink that then fails to insert is simply skipped, like a retired one.
 */
export async function takeCatalogNumber(db: Db): Promise<number> {
  const row = await db.$client
    .prepare('UPDATE catalog_meta SET next_catalog_number = next_catalog_number + 1 WHERE id = 1 RETURNING next_catalog_number - 1 AS n')
    .first<{ n: number }>();
  if (!row) throw new Error('catalog_meta is empty: apply migration 0003_catalog_meta.');
  return row.n;
}
