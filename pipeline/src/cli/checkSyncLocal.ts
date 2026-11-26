/**
 * Pages through GET /catalog/sync on a running `wrangler dev` (default http://localhost:8787)
 * and checks every drink, brand and variant in data/out/catalog-us.json comes back.
 * Usage: npm run dev -w @app/api   (in another terminal)
 *        npm run check-sync:local -w pipeline [-- http://localhost:8787 [page size]]
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { OUT_DIR } from '../paths';
import type { Catalog } from '../types';

const base = process.argv[2] ?? 'http://localhost:8787';
const limit = process.argv[3];
if (limit !== undefined && !/^\d+$/.test(limit)) throw new Error(`Page size must be a number: ${limit}`);
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) throw new Error(`Local servers only: ${base}`);

interface SyncPage {
  brands: { id: string }[];
  drinks: { id: string; catalogNumber: number }[];
  variants: { gtin: string }[];
  removed: { brandIds: string[]; drinkIds: string[]; gtins: string[] };
  cursor: string;
  hasMore: boolean;
}

const brands = new Set<string>();
const drinks = new Set<string>();
const variants = new Set<string>();
let cursor: string | undefined;
let pages = 0;
do {
  const url = new URL('/catalog/sync', base);
  if (cursor) url.searchParams.set('since', cursor);
  if (limit) url.searchParams.set('limit', limit);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GET ${url} → ${res.status}: ${await res.text()}`);
  const page = (await res.json()) as SyncPage;
  page.brands.forEach((b) => brands.add(b.id));
  page.drinks.forEach((d) => drinks.add(d.id));
  page.variants.forEach((v) => variants.add(v.gtin));
  page.removed.drinkIds.forEach((id) => drinks.delete(id));
  page.removed.brandIds.forEach((id) => brands.delete(id));
  page.removed.gtins.forEach((g) => variants.delete(g));
  cursor = page.cursor;
  pages++;
  if (!page.hasMore) break;
} while (pages < 10_000);

const catalog = JSON.parse(await readFile(join(OUT_DIR, 'catalog-us.json'), 'utf8')) as Catalog;
const expected = { brands: catalog.brands.length, drinks: catalog.drinks.length, variants: catalog.variants.length };
const got = { brands: brands.size, drinks: drinks.size, variants: variants.size };
console.log(`Synced ${pages} pages: ${got.drinks} drinks, ${got.brands} brands, ${got.variants} variants.`);
const missingGtins = catalog.variants.filter((v) => !variants.has(v.gtin)).length;
if (got.brands !== expected.brands || got.drinks !== expected.drinks || got.variants !== expected.variants || missingGtins > 0) {
  console.error(`Expected ${JSON.stringify(expected)}; ${missingGtins} catalog barcodes missing from sync.`);
  process.exit(1);
}
console.log('OK: /catalog/sync returns the whole catalog.');
