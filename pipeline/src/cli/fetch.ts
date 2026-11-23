/**
 * Downloads energy drinks from the Open Food Facts search API into data/raw.
 * Usage: npm run fetch -w pipeline [-- --refresh]
 *
 * Results are split by country (and by Nutri-Score grade where a country is still
 * over OFF's 1,000-result limit). A manifest records each query's count so the
 * report can state coverage.
 */
import { writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fetchQuery } from '../off/client';
import { fetchCategoryByCountry } from '../off/partition';
import { createLimiter } from '../off/rateLimiter';
import { KNOWN_COUNTRY_TAGS } from '../normalize/countries';
import { CATEGORY, VARIANT_CATEGORIES, RAW_DIR } from '../paths';

const US_TAG = 'en:united-states';

// OFF allows about 10 search requests a minute; stay well under it.
const limiter = createLimiter(10_000);
const opts = { cacheDir: RAW_DIR, limiter, refresh: process.argv.includes('--refresh'), log: console.log };

const first = await fetchQuery({ categories_tags: CATEGORY }, opts);
const seen = new Set<string>(KNOWN_COUNTRY_TAGS);
for (const p of first.products) {
  for (const tag of (p as { countries_tags?: string[] }).countries_tags ?? []) if (tag.startsWith('en:')) seen.add(tag);
}
// The US is the launch region (D-05), so fetch it first.
const countries = [...seen].filter((t) => t !== 'en:world').sort((a, b) => Number(b === US_TAG) - Number(a === US_TAG) || a.localeCompare(b));

const { products, log, categoryCount } = await fetchCategoryByCountry(CATEGORY, countries, opts);
const variants = [];
for (const category of VARIANT_CATEGORIES) {
  const r = await fetchQuery({ categories_tags: category }, opts);
  variants.push({ category, count: r.count, fetched: r.products.length, truncated: r.truncated });
}

const unique = new Set(products.map((p) => (p as { code?: string }).code)).size;
await mkdir(RAW_DIR, { recursive: true });
await writeFile(
  join(RAW_DIR, 'manifest.json'),
  JSON.stringify({ fetchedAt: new Date().toISOString(), category: CATEGORY, categoryCount, uniqueFetched: unique, queries: log, variants }, null, 2),
);
console.log(`${CATEGORY}: ${unique} unique products fetched of ${categoryCount} OFF reports`);
