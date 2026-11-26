/**
 * Pages through GET /catalog/sync on a running `wrangler dev` (default http://localhost:8787)
 * and checks every drink, brand and variant in data/out/catalog-us.json comes back.
 * Usage: npm run dev -w @app/api   (in another terminal)
 *        npm run check-sync:local -w pipeline [-- http://localhost:8787 [page size]]
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseNumberFile } from '../load/catalogNumbers';
import { OUT_DIR, PIPELINE_DIR } from '../paths';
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
const numbers = parseNumberFile(await readFile(join(PIPELINE_DIR, 'catalog-numbers.json'), 'utf8'));
console.log(`Synced ${pages} pages: ${drinks.size} drinks, ${brands.size} brands, ${variants.size} variants.`);

// Every catalog entry must arrive. Extras are allowed: retired drinks kept for their collectors still sync.
const missing = {
  brands: catalog.brands.filter((b) => !brands.has(numbers.brands[b.key]?.id ?? '')).length,
  drinks: catalog.drinks.filter((d) => !drinks.has(numbers.drinks[d.key]?.id ?? '')).length,
  variants: catalog.variants.filter((v) => !variants.has(v.gtin)).length,
};
if (missing.brands + missing.drinks + missing.variants > 0) {
  console.error(`Missing from sync: ${JSON.stringify(missing)}`);
  process.exit(1);
}
const extra = drinks.size - catalog.drinks.length;
console.log(`OK: /catalog/sync returns all ${catalog.drinks.length} catalog drinks${extra > 0 ? ` (plus ${extra} retired drinks kept for collectors)` : ''}.`);
