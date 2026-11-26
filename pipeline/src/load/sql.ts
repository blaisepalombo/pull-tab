/**
 * The normalized catalog → SQL for the API's D1 schema (apps/api/src/db/schema.ts).
 *
 * Re-running is safe: every write is an upsert that only touches a row when a
 * pipeline-owned column actually changed, so unchanged rows don't fire the D-22
 * change-log triggers and clients don't re-download them. The loader never writes
 * `catalog_changes` itself; the triggers do.
 *
 * Columns the pipeline doesn't own are set on insert and then left alone: rarity
 * (later D-09 passes and admin change it), image (D-10: null until a photo passes the
 * quality check) and the first-logged / photo credits (D-08).
 */
import { createHash } from 'node:crypto';
import type { CatalogBrand, CatalogDrink, CatalogVariant } from '../types';
import { slugify } from '../normalize/text';
import type { NumberFile } from './catalogNumbers';
import { placeholderColors } from './colors';

type Value = string | number | boolean | null;

/** A UUID (version 5 layout) derived from `name`, so the same input always gives the same id. */
export function nameUuid(name: string): string {
  const h = createHash('sha1').update(name).digest();
  h[6] = (h[6]! & 0x0f) | 0x50;
  h[8] = (h[8]! & 0x3f) | 0x80;
  const hex = h.subarray(0, 16).toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function sqlValue(value: Value): string {
  if (value === null) return 'NULL';
  if (typeof value === 'boolean') return value ? '1' : '0';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error(`Not a finite number: ${value}`);
    return String(value);
  }
  return `'${value.replace(/'/g, "''")}'`;
}

const row = (values: Value[]) => `(${values.map(sqlValue).join(', ')})`;
const list = (values: string[]) => (values.length === 0 ? '(NULL)' : `(${values.map(sqlValue).join(', ')})`);

/** Rows per INSERT, to stay well under D1's statement size limit. */
const CHUNK = 50;

function chunks<T>(items: T[], size = CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** `a IS NOT b` for each column: true when the incoming row differs from the stored one. */
function changed(table: string, columns: string[]): string {
  return columns.map((c) => `${table}.${c} IS NOT excluded.${c}`).join(' OR ');
}

function upsert(table: string, columns: string[], conflict: string, update: string[], rows: Value[][], now: string): string[] {
  const set = [...update.map((c) => `${c} = excluded.${c}`), `updated_at = ${sqlValue(now)}`].join(', ');
  return chunks(rows).map(
    (part) =>
      `INSERT INTO ${table} (${columns.join(', ')}) VALUES ${part.map(row).join(', ')} ` +
      `ON CONFLICT(${conflict}) DO UPDATE SET ${set} WHERE ${changed(table, update)};`,
  );
}

export interface Catalog {
  brands: CatalogBrand[];
  drinks: CatalogDrink[];
  variants: CatalogVariant[];
}

/** One unique slug per brand, stable for a given set of brand names. */
export function brandSlugs(brands: CatalogBrand[]): Map<string, string> {
  const taken = new Set<string>();
  const out = new Map<string, string>();
  for (const b of [...brands].sort((x, y) => x.key.localeCompare(y.key))) {
    const base = slugify(b.name) || b.key;
    let slug = base;
    for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
    taken.add(slug);
    out.set(b.key, slug);
  }
  return out;
}

/** The variant's country: the region set when it is sold there (D-05), else its first country. */
export function variantCountry(v: CatalogVariant, region: string): string | null {
  return v.countries.includes(region) ? region : (v.countries[0] ?? null);
}

export interface SqlOptions {
  now: string;
  region: string;
  /**
   * Remove catalog rows that aren't the pipeline's (the API's invented demo seed), with the
   * local logs that point at them. Local databases only.
   */
  replaceOtherCatalog: boolean;
}

export function catalogSql(catalog: Catalog, numbers: NumberFile, opts: SqlOptions): string[] {
  const { now, region } = opts;
  const brandId = (key: string) => {
    const id = numbers.brands[key]?.id;
    if (!id) throw new Error(`No id for brand ${key}`);
    return id;
  };
  const drinkNumber = (key: string) => {
    const n = numbers.drinks[key];
    if (!n || n.retired) throw new Error(`No active catalog number for drink ${key}`);
    return n;
  };

  const drinkIds = catalog.drinks.map((d) => drinkNumber(d.key).id);
  const allNumberedIds = Object.values(numbers.drinks).map((d) => d.id);
  const retiredIds = Object.values(numbers.drinks)
    .filter((d) => d.retired)
    .map((d) => d.id);
  const brandIds = catalog.brands.map((b) => brandId(b.key));
  const allBrandIds = Object.values(numbers.brands).map((b) => b.id);
  const slugs = brandSlugs(catalog.brands);
  const statements: string[] = [];

  if (opts.replaceOtherCatalog) {
    const notOurs = `drink_id NOT IN ${list(allNumberedIds)}`;
    statements.push(
      `DELETE FROM sightings WHERE ${notOurs};`,
      `DELETE FROM collection WHERE ${notOurs};`,
      `DELETE FROM drinks WHERE id NOT IN ${list(allNumberedIds)};`,
      `DELETE FROM brands WHERE id NOT IN ${list(allBrandIds)};`,
    );
  }

  statements.push(
    ...upsert(
      'brands',
      ['id', 'name', 'slug', 'country', 'updated_at'],
      'id',
      ['name', 'slug', 'country'],
      catalog.brands.map((b) => [brandId(b.key), b.name, slugs.get(b.key)!, null, now]),
      now,
    ),
  );

  statements.push(
    ...upsert(
      'drinks',
      [
        'id',
        'catalog_number',
        'brand_id',
        'line',
        'flavor',
        'sugar_free',
        'rarity',
        'status',
        'color_primary',
        'color_secondary',
        'color_accent',
        'source',
        'updated_at',
      ],
      'id',
      ['brand_id', 'line', 'flavor', 'sugar_free', 'status', 'color_primary', 'color_secondary', 'color_accent', 'source'],
      catalog.drinks.map((d) => {
        const n = drinkNumber(d.key);
        const c = placeholderColors(d);
        const status = d.rarity.tier === 'discontinued' ? 'discontinued' : 'active';
        return [n.id, n.catalogNumber, brandId(d.brandKey), d.line, d.flavor, d.sugarFree, d.rarity.tier, status, c.primary, c.secondary, c.accent, d.source, now];
      }),
      now,
    ),
  );

  // Regions: add new ones, drop ones the drink is no longer sold in.
  const regionRows = catalog.drinks.flatMap((d) => d.regions.map((r) => [drinkNumber(d.key).id, r] as Value[]));
  for (const part of chunks(regionRows)) {
    statements.push(`INSERT OR IGNORE INTO drink_regions (drink_id, region) VALUES ${part.map(row).join(', ')};`);
  }
  const pairs = regionRows.map(([id, r]) => `${id}|${r}`);
  statements.push(`DELETE FROM drink_regions WHERE drink_id IN ${list(drinkIds)} AND (drink_id || '|' || region) NOT IN ${list(pairs)};`);

  const keyToId = new Map(catalog.drinks.map((d) => [d.key, drinkNumber(d.key).id]));
  statements.push(
    ...upsert(
      'variants',
      ['gtin', 'drink_id', 'size_ml', 'pack_count', 'country', 'caffeine_mg', 'sugar_g', 'updated_at'],
      'gtin',
      ['drink_id', 'size_ml', 'pack_count', 'country', 'caffeine_mg', 'sugar_g'],
      catalog.variants.map((v) => {
        const id = keyToId.get(v.drinkKey);
        if (!id) throw new Error(`Variant ${v.gtin} points at unknown drink ${v.drinkKey}`);
        return [v.gtin, id, v.sizeMl, v.packCount, variantCountry(v, region), v.caffeineMg, v.sugarG, now];
      }),
      now,
    ),
  );
  statements.push(
    `DELETE FROM variants WHERE drink_id IN ${list(allNumberedIds)} AND gtin NOT IN ${list(catalog.variants.map((v) => v.gtin))};`,
  );

  // Drinks that left the catalog: keep (as discontinued) any that users logged, delete the rest (D-22).
  if (retiredIds.length > 0) {
    const logged = `(id IN (SELECT drink_id FROM collection) OR id IN (SELECT drink_id FROM sightings))`;
    statements.push(
      `UPDATE drinks SET status = 'discontinued', updated_at = ${sqlValue(now)} WHERE id IN ${list(retiredIds)} AND status <> 'discontinued' AND ${logged};`,
      `DELETE FROM drinks WHERE id IN ${list(retiredIds)} AND NOT ${logged};`,
    );
  }
  statements.push(
    `DELETE FROM brands WHERE id IN ${list(allBrandIds)} AND id NOT IN ${list(brandIds)} AND id NOT IN (SELECT brand_id FROM drinks);`,
  );

  // D-09 audit log: the first-pass tier is recorded once per drink as an unverified data pass.
  const reviews = catalog.drinks.map((d) => [
    nameUuid(`rarity-data-pass:${drinkNumber(d.key).id}`),
    drinkNumber(d.key).id,
    'data',
    null,
    d.rarity.tier,
    `Unverified first data pass (D-09): ${d.rarity.reasons.join('; ')}.${d.rarity.nearBoundary ? ' Near a tier boundary.' : ''}`,
    'pipeline',
    now,
  ]);
  for (const part of chunks(reviews)) {
    statements.push(
      `INSERT INTO rarity_reviews (id, drink_id, pass, from_rarity, to_rarity, reasoning, reviewer, created_at) ` +
        `SELECT * FROM (VALUES ${part.map(row).join(', ')}) AS v ` +
        `WHERE NOT EXISTS (SELECT 1 FROM rarity_reviews r WHERE r.drink_id = v.column2 AND r.pass = 'data');`,
    );
  }
  return statements;
}
