import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { normalizeAll, toCatalog } from '../src/build';
import { assignNumbers, emptyNumberFile, parseNumberFile, serializeNumberFile } from '../src/load/catalogNumbers';
import { paleTint, placeholderColors } from '../src/load/colors';
import { catalogSql, nameUuid, sqlValue, variantCountry } from '../src/load/sql';
import type { CatalogDrink } from '../src/types';

const MIGRATIONS = join(__dirname, '..', '..', 'apps', 'api', 'migrations');
const fixture = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'off-sample.json'), 'utf8')) as { products: unknown[] };
const catalog = toCatalog(normalizeAll(fixture.products).groups);

let counter = 0;
const testId = () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`;

function freshDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) {
    db.exec(readFileSync(join(MIGRATIONS, file), 'utf8'));
  }
  return db;
}

const count = (db: DatabaseSync, sql: string) => (db.prepare(sql).get() as { n: number }).n;
const maxSeq = (db: DatabaseSync) => count(db, 'SELECT coalesce(max(seq), 0) AS n FROM catalog_changes');
const run = (db: DatabaseSync, statements: string[]) => {
  for (const s of statements) db.exec(s);
};
const opts = { now: '2026-11-25T00:00:00.000Z', region: 'US', replaceOtherCatalog: true };

describe('assignNumbers', () => {
  it('numbers drinks by brand name, then flavor, regular before sugar-free', () => {
    counter = 0;
    const numbers = assignNumbers(emptyNumberFile(), catalog.brands, catalog.drinks, testId);
    const order = Object.entries(numbers.drinks)
      .sort(([, a], [, b]) => a.catalogNumber - b.catalogNumber)
      .map(([key]) => key);
    expect(order).toEqual([
      'brightwake|frost-limited|sf',
      'halden|citrus-rush|reg',
      'halden|citrus-rush|sf',
      'voltfern|drift-mango|reg',
      'voltfern|old-recipe|reg',
    ]);
    expect(numbers.next).toBe(6);
  });

  it('keeps existing numbers, appends new drinks and never reuses a retired number', () => {
    counter = 0;
    const first = assignNumbers(emptyNumberFile(), catalog.brands, catalog.drinks, testId);
    const withoutVoltfern = catalog.drinks.filter((d) => d.brandKey !== 'voltfern');
    const added: CatalogDrink = { ...catalog.drinks[0]!, key: 'aardvark|new|reg', brandKey: 'aardvark', flavor: 'New' };
    const second = assignNumbers(first, [...catalog.brands, { key: 'aardvark', name: 'Aardvark', drinkCount: 1 }], [...withoutVoltfern, added], testId);
    expect(second.drinks['halden|citrus-rush|reg']).toEqual(first.drinks['halden|citrus-rush|reg']);
    expect(second.drinks['voltfern|drift-mango|reg']).toMatchObject({ catalogNumber: 4, retired: true });
    expect(second.drinks['aardvark|new|reg']?.catalogNumber).toBe(6);
    expect(second.next).toBe(7);

    const third = assignNumbers(second, catalog.brands, catalog.drinks, testId);
    expect(third.drinks['voltfern|drift-mango|reg']).toEqual({ id: first.drinks['voltfern|drift-mango|reg']!.id, catalogNumber: 4 });
  });

  it('gives each brand a slug once; a later brand with the same name gets a new one', () => {
    counter = 0;
    const first = assignNumbers(emptyNumberFile(), catalog.brands, catalog.drinks, testId);
    expect(first.brands['halden']?.slug).toBe('halden');
    const clash = [{ key: 'haldan', name: 'Halden', drinkCount: 1 }, ...catalog.brands];
    const second = assignNumbers(first, clash, catalog.drinks, testId);
    expect(second.brands['halden']?.slug).toBe('halden');
    expect(second.brands['haldan']?.slug).toBe('halden-2');
  });

  it('refuses a malformed numbers file instead of starting over', () => {
    counter = 0;
    const good = serializeNumberFile(assignNumbers(emptyNumberFile(), catalog.brands, catalog.drinks, testId));
    expect(parseNumberFile(good).next).toBe(6);
    expect(() => parseNumberFile(`<<<<<<< HEAD\n${good}`)).toThrow();
    const dupe = JSON.parse(good) as { drinks: Record<string, { catalogNumber: number }> };
    Object.values(dupe.drinks)[1]!.catalogNumber = 1;
    expect(() => parseNumberFile(JSON.stringify(dupe))).toThrow(/unique/);
    expect(() => parseNumberFile(JSON.stringify({ ...JSON.parse(good), next: 2 }))).toThrow(/next/);
    expect(() => parseNumberFile(JSON.stringify({ ...JSON.parse(good), version: 2 }))).toThrow(/version/);
  });

  it('serializes with sorted keys', () => {
    counter = 0;
    const text = serializeNumberFile(assignNumbers(emptyNumberFile(), catalog.brands, catalog.drinks, testId));
    const parsed = JSON.parse(text) as { drinks: Record<string, unknown> };
    expect(Object.keys(parsed.drinks)).toEqual([...Object.keys(parsed.drinks)].sort());
    expect(text.endsWith('\n')).toBe(true);
  });
});

describe('catalogSql against the API migrations', () => {
  counter = 0;
  const numbers = assignNumbers(emptyNumberFile(), catalog.brands, catalog.drinks, testId);

  it('loads a new brand that shares an existing brand name without a slug clash', () => {
    const db = freshDb();
    run(db, catalogSql(catalog, numbers, opts));
    const brand = { key: 'haldan', name: 'Halden', drinkCount: 1 };
    const drink = { ...catalog.drinks[0]!, key: 'haldan|other|reg', brandKey: 'haldan', flavor: 'Other' };
    const next = { ...catalog, brands: [brand, ...catalog.brands], drinks: [...catalog.drinks, drink] };
    run(db, catalogSql(next, assignNumbers(numbers, next.brands, next.drinks, testId), opts));
    const slugs = db.prepare('SELECT slug FROM brands ORDER BY slug').all().map((r) => (r as { slug: string }).slug);
    expect(slugs).toEqual(['brightwake', 'halden', 'halden-2', 'voltfern']);
  });

  it('loads brands, drinks, regions and variants', () => {
    const db = freshDb();
    run(db, catalogSql(catalog, numbers, opts));
    expect(count(db, 'SELECT count(*) AS n FROM brands')).toBe(3);
    expect(count(db, 'SELECT count(*) AS n FROM drinks')).toBe(5);
    expect(count(db, 'SELECT count(*) AS n FROM variants')).toBe(catalog.variants.length);
    expect(count(db, 'SELECT count(*) AS n FROM drink_regions')).toBe(catalog.drinks.reduce((n, d) => n + d.regions.length, 0));
    // Every brand, drink and variant reached the change log through the triggers.
    expect(count(db, 'SELECT count(*) AS n FROM catalog_changes WHERE deleted = 0')).toBe(3 + 5 + catalog.variants.length);
  });

  it('writes colors sampled from the photo, and keyword or brand colors for the rest (#28)', () => {
    const db = freshDb();
    const key = 'halden|citrus-rush|reg';
    const imageUrl = catalog.drinks.find((d) => d.key === key)!.image!.url;
    run(db, catalogSql(catalog, numbers, { ...opts, colors: { [key]: { primary: '#123456', secondary: '#ABCDEF', accent: '#FEDCBA', imageUrl } } }));
    const row = (k: string) =>
      db.prepare('SELECT color_primary AS p, color_secondary AS s, color_accent AS a FROM drinks WHERE id = ?').get(numbers.drinks[k]!.id) as Record<string, string>;
    expect(row(key)).toEqual({ p: '#123456', s: '#ABCDEF', a: '#FEDCBA' });
    // No photo colors: the citrus keyword palette, as the light can for sugar-free.
    expect(row('halden|citrus-rush|sf').s).toBe('#F5D531');
  });

  it('syncs only the drink whose colors change on a re-run, and a repeat is a no-op', () => {
    const db = freshDb();
    run(db, catalogSql(catalog, numbers, opts));
    const before = maxSeq(db);
    const key = 'halden|citrus-rush|reg';
    const imageUrl = catalog.drinks.find((d) => d.key === key)!.image!.url;
    const withColors = { ...opts, colors: { [key]: { primary: '#123456', secondary: '#ABCDEF', accent: '#FEDCBA', imageUrl } } };
    run(db, catalogSql(catalog, numbers, withColors));
    expect(db.prepare('SELECT entity, entity_id FROM catalog_changes WHERE seq > ?').all(before)).toEqual([
      { entity: 'drink', entity_id: numbers.drinks[key]!.id },
    ]);
    const after = maxSeq(db);
    run(db, catalogSql(catalog, numbers, withColors));
    expect(maxSeq(db)).toBe(after);
  });

  it('stores no image or credits yet, and only factual tags (D-33)', () => {
    const db = freshDb();
    run(db, catalogSql(catalog, numbers, opts));
    expect(count(db, 'SELECT count(*) AS n FROM drinks WHERE image_url IS NOT NULL OR first_logged_by_name IS NOT NULL OR photo_credit_name IS NOT NULL')).toBe(0);
    expect(db.prepare("SELECT status, limited_edition FROM drinks WHERE flavor = 'Old Recipe'").get()).toEqual({ status: 'discontinued', limited_edition: 0 });
    expect(count(db, 'SELECT count(*) AS n FROM drinks WHERE limited_edition = 1')).toBe(catalog.drinks.filter((d) => d.limitedEdition).length);
    expect(count(db, 'SELECT count(*) AS n FROM drinks WHERE limited_edition = 1')).toBeGreaterThan(0);
  });

  it('is a no-op for the change log when re-run with the same data', () => {
    const db = freshDb();
    run(db, catalogSql(catalog, numbers, opts));
    const before = maxSeq(db);
    run(db, catalogSql(catalog, numbers, { ...opts, now: '2026-11-26T00:00:00.000Z' }));
    expect(maxSeq(db)).toBe(before);
  });

  it('syncs a drink whose limited-edition tag changes', () => {
    const db = freshDb();
    run(db, catalogSql(catalog, numbers, opts));
    const before = maxSeq(db);
    const tagged = { ...catalog, drinks: catalog.drinks.map((d) => (d.key === 'halden|citrus-rush|reg' ? { ...d, limitedEdition: true } : d)) };
    run(db, catalogSql(tagged, numbers, opts));
    expect(db.prepare('SELECT entity_id FROM catalog_changes WHERE seq > ?').all(before)).toEqual([{ entity_id: numbers.drinks['halden|citrus-rush|reg']!.id }]);
  });

  it('moves only the changed drink to the end of the change log', () => {
    const db = freshDb();
    run(db, catalogSql(catalog, numbers, opts));
    const before = maxSeq(db);
    const renamed = { ...catalog, drinks: catalog.drinks.map((d) => (d.key === 'halden|citrus-rush|reg' ? { ...d, flavor: 'Citrus Rush Classic' } : d)) };
    run(db, catalogSql(renamed, numbers, opts));
    const moved = db.prepare('SELECT entity, entity_id FROM catalog_changes WHERE seq > ?').all(before);
    expect(moved).toEqual([{ entity: 'drink', entity_id: numbers.drinks['halden|citrus-rush|reg']!.id }]);
  });

  it('clears the demo catalog and the local logs that point at it', () => {
    const db = freshDb();
    db.exec(`
      INSERT INTO brands (id, name, slug, country, updated_at) VALUES ('demo-brand', 'Demo', 'demo', 'US', 'x');
      INSERT INTO drinks (id, catalog_number, brand_id, flavor, color_primary, color_secondary, color_accent, source, updated_at)
        VALUES ('demo-drink', 1, 'demo-brand', 'Demo', '#000000', '#000000', '#000000', 'manual', 'x');
      INSERT INTO users (id, display_name, created_at) VALUES ('u1', 'Someone', 'x');
      INSERT INTO collection (user_id, drink_id, first_logged_at, first_variant_gtin, updated_at) VALUES ('u1', 'demo-drink', 'x', '00000000000000', 'x');
    `);
    run(db, catalogSql(catalog, numbers, opts));
    expect(count(db, "SELECT count(*) AS n FROM drinks WHERE id = 'demo-drink'")).toBe(0);
    expect(count(db, "SELECT count(*) AS n FROM brands WHERE id = 'demo-brand'")).toBe(0);
    expect(count(db, 'SELECT count(*) AS n FROM collection')).toBe(0);
    expect(count(db, 'SELECT min(catalog_number) AS n FROM drinks')).toBe(1);
  });

  it('never deletes drinks the API created (live imports, pending drinks) or their logs (D-38)', () => {
    const db = freshDb();
    db.exec(`
      INSERT INTO brands (id, name, slug, country, updated_at) VALUES ('api-brand', 'Volt Rush', 'volt-rush', NULL, 'x');
      INSERT INTO drinks (id, catalog_number, brand_id, flavor, status, color_primary, color_secondary, color_accent, source, updated_at)
        VALUES ('live-drink', 10001, 'api-brand', 'Cream Soda', 'active', '#000000', '#000000', '#000000', 'openfoodfacts', 'x'),
               ('pending-drink', 10002, 'api-brand', 'Mango', 'pending', '#000000', '#000000', '#000000', 'user', 'x');
      INSERT INTO users (id, display_name, created_at) VALUES ('u1', 'Someone', 'x');
      INSERT INTO collection (user_id, drink_id, first_logged_at, first_variant_gtin, updated_at) VALUES ('u1', 'live-drink', 'x', '00000000000000', 'x');
    `);
    run(db, catalogSql(catalog, numbers, opts));
    expect(count(db, "SELECT count(*) AS n FROM drinks WHERE id IN ('live-drink', 'pending-drink')")).toBe(2);
    expect(count(db, "SELECT count(*) AS n FROM brands WHERE id = 'api-brand'")).toBe(1);
    expect(count(db, 'SELECT count(*) AS n FROM collection')).toBe(1);
  });

  it("never moves a barcode off a drink the API created onto the pipeline's drink (D-38)", () => {
    const db = freshDb();
    const gtin = catalog.variants[0]!.gtin;
    db.exec(`
      INSERT INTO brands (id, name, slug, country, updated_at) VALUES ('api-brand', 'Volt Rush', 'volt-rush', NULL, 'x');
      INSERT INTO drinks (id, catalog_number, brand_id, flavor, status, color_primary, color_secondary, color_accent, source, updated_at)
        VALUES ('live-drink', 10001, 'api-brand', 'Cream Soda', 'active', '#000000', '#000000', '#000000', 'openfoodfacts', 'x');
      INSERT INTO variants (gtin, drink_id, pack_count, updated_at) VALUES ('${gtin}', 'live-drink', 1, 'x');
    `);
    run(db, catalogSql(catalog, numbers, opts));
    expect((db.prepare('SELECT drink_id AS d FROM variants WHERE gtin = ?').get(gtin) as { d: string }).d).toBe('live-drink');
  });

  it('refuses to hand out numbers in the API range (D-38)', () => {
    const nearlyFull = { ...emptyNumberFile(), next: 10000 };
    expect(() => assignNumbers(nearlyFull, catalog.brands, catalog.drinks, testId)).toThrow(/10001 and up belong to the API/);
  });

  it('keeps a retired drink that users logged as discontinued and deletes one nobody logged', () => {
    const db = freshDb();
    run(db, catalogSql(catalog, numbers, opts));
    const halden = numbers.drinks['halden|citrus-rush|reg']!.id;
    db.exec(`
      INSERT INTO users (id, display_name, created_at) VALUES ('u1', 'Someone', 'x');
      INSERT INTO collection (user_id, drink_id, first_logged_at, first_variant_gtin, updated_at) VALUES ('u1', '${halden}', 'x', '00081234000011', 'x');
    `);
    const remaining = catalog.drinks.filter((d) => d.key !== 'halden|citrus-rush|reg' && d.key !== 'brightwake|frost-limited|sf');
    const next = {
      brands: catalog.brands.filter((b) => b.key !== 'brightwake'),
      drinks: remaining,
      variants: catalog.variants.filter((v) => remaining.some((d) => d.key === v.drinkKey)),
    };
    const nextNumbers = assignNumbers(numbers, next.brands, next.drinks);
    run(db, catalogSql(next, nextNumbers, opts));
    expect(db.prepare('SELECT status FROM drinks WHERE id = ?').get(halden)).toEqual({ status: 'discontinued' });
    // A kept drink keeps its barcodes, so an old can still scans.
    expect(count(db, `SELECT count(*) AS n FROM variants WHERE drink_id = '${halden}'`)).toBe(3);
    expect(count(db, `SELECT count(*) AS n FROM drinks WHERE id = '${numbers.drinks['brightwake|frost-limited|sf']!.id}'`)).toBe(0);
    expect(count(db, "SELECT count(*) AS n FROM brands WHERE slug = 'brightwake'")).toBe(0);
    expect(count(db, 'SELECT count(*) AS n FROM catalog_changes WHERE deleted = 1')).toBeGreaterThan(0);
  });
});

describe('sql helpers', () => {
  it('escapes quotes and rejects non-finite numbers', () => {
    expect(sqlValue("Witch's Brew")).toBe("'Witch''s Brew'");
    expect(sqlValue(null)).toBe('NULL');
    expect(sqlValue(true)).toBe('1');
    expect(() => sqlValue(Number.NaN)).toThrow();
  });

  it('derives stable UUIDs', () => {
    expect(nameUuid('a')).toBe(nameUuid('a'));
    expect(nameUuid('a')).not.toBe(nameUuid('b'));
    expect(nameUuid('a')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('picks the region as the variant country when it is sold there', () => {
    const v = catalog.variants[0]!;
    expect(variantCountry({ ...v, countries: ['CA', 'US'] }, 'US')).toBe('US');
    expect(variantCountry({ ...v, countries: ['FR'] }, 'US')).toBe('FR');
    expect(variantCountry({ ...v, countries: [] }, 'US')).toBeNull();
  });

  it('gives a brand one palette and a light can for sugar-free', () => {
    const reg = placeholderColors({ brandKey: 'halden', sugarFree: false });
    const sf = placeholderColors({ brandKey: 'halden', sugarFree: true });
    expect(sf).toEqual({ primary: paleTint(reg.primary), secondary: reg.primary, accent: reg.accent });
    expect(reg.primary).toMatch(/^#[0-9A-F]{6}$/);
  });
});
