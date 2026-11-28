/**
 * The normalized catalog → SQL for the API's D1 schema (apps/api/src/db/schema.ts).
 *
 * Re-running is safe: every write is an upsert that only touches a row when a
 * pipeline-owned column actually changed, so unchanged rows don't fire the D-22
 * change-log triggers and clients don't re-download them. The loader never writes
 * `catalog_changes` itself; the triggers do.
 *
 * Columns the pipeline doesn't own are set on insert and then left alone: image (D-10: null
 * until a photo passes the quality check) and the first-logged / photo credits (D-08). The
 * factual tags (status, limited_edition, D-33) come from the data, so the pipeline owns them.
 */
import { createHash } from 'node:crypto';
import type { CatalogBrand, CatalogDrink, CatalogVariant } from '../types';
import { PIPELINE_MAX_NUMBER, type NumberFile } from './catalogNumbers';
import { drinkColors, type SampledColors } from './colors';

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

function upsert(table: string, columns: string[], conflict: string, update: string[], rows: Value[][], now: string, onlyWhere?: string): string[] {
  const set = [...update.map((c) => `${c} = excluded.${c}`), `updated_at = ${sqlValue(now)}`].join(', ');
  const where = onlyWhere ? `(${changed(table, update)}) AND ${onlyWhere}` : changed(table, update);
  return chunks(rows).map(
    (part) =>
      `INSERT INTO ${table} (${columns.join(', ')}) VALUES ${part.map(row).join(', ')} ` +
      `ON CONFLICT(${conflict}) DO UPDATE SET ${set} WHERE ${where};`,
  );
}

export interface Catalog {
  brands: CatalogBrand[];
  drinks: CatalogDrink[];
  variants: CatalogVariant[];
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
  /** Colors sampled from each drink's photo (data/out/colors-us.json); fallbacks fill the rest. */
  colors?: SampledColors;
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
  const statements: string[] = [];

  if (opts.replaceOtherCatalog) {
    // Only the invented demo seed (source 'manual') is replaced. Drinks the API created (live
    // Open Food Facts imports and users' pending drinks, #14) aren't in the numbers file and are
    // never deleted, nor are their logs (D-38).
    const otherSeed = `SELECT id FROM drinks WHERE source = 'manual' AND id NOT IN ${list(allNumberedIds)}`;
    statements.push(
      `DELETE FROM sightings WHERE drink_id IN (${otherSeed});`,
      `DELETE FROM collection WHERE drink_id IN (${otherSeed});`,
      `DELETE FROM variants WHERE drink_id IN (${otherSeed});`,
      `DELETE FROM drinks WHERE id IN (${otherSeed});`,
      `DELETE FROM brands WHERE id NOT IN ${list(allBrandIds)} AND id NOT IN (SELECT brand_id FROM drinks);`,
    );
  }

  statements.push(
    ...upsert(
      'brands',
      ['id', 'name', 'slug', 'country', 'updated_at'],
      'id',
      // The slug is fixed when the brand is first numbered (catalog-numbers.json), so it isn't updated.
      ['name', 'country'],
      catalog.brands.map((b) => [brandId(b.key), b.name, numbers.brands[b.key]!.slug, null, now]),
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
        'limited_edition',
        'status',
        'color_primary',
        'color_secondary',
        'color_accent',
        'source',
        'updated_at',
      ],
      'id',
      ['brand_id', 'line', 'flavor', 'sugar_free', 'limited_edition', 'status', 'color_primary', 'color_secondary', 'color_accent', 'source'],
      catalog.drinks.map((d) => {
        const n = drinkNumber(d.key);
        const c = drinkColors(d, opts.colors);
        return [n.id, n.catalogNumber, brandId(d.brandKey), d.line, d.flavor, d.sugarFree, d.limitedEdition, d.status, c.primary, c.secondary, c.accent, d.source, now];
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
      // A barcode on a drink the API created (D-38) stays on it, with its logs, until the pipeline
      // can adopt those drinks: it's never moved onto the pipeline's drink.
      `(SELECT catalog_number FROM drinks WHERE id = variants.drink_id) <= ${PIPELINE_MAX_NUMBER}`,
    ),
  );
  statements.push(
    // Only active drinks: a retired drink kept for its collectors keeps its barcodes, so old cans still scan.
    `DELETE FROM variants WHERE drink_id IN ${list(drinkIds)} AND gtin NOT IN ${list(catalog.variants.map((v) => v.gtin))};`,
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

  return statements;
}
