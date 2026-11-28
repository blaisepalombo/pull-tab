/**
 * Builds the normalized US catalog and the report from cached raw pages (no network).
 * Usage: npm run build-catalog -w pipeline
 *
 * Writes data/out/catalog-us.json, ambiguous-gtins.json and rejected.json, and the
 * generated block of docs/catalog-report.md. The US set comes from the US query alone
 * (it fits under OFF's 1,000-result limit). Global numbers are reported as not yet
 * collected until the global fetch completes (D-28).
 */
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { groupsInRegion, normalizeAll, toCatalog } from '../build';
import { cleanupReport } from '../cleanupReport';
import { queryLabel } from '../off/client';
import { US } from '../normalize/countries';
import { mergeReport, renderGenerated } from '../report';
import { computeStats } from '../stats';
import { CATEGORY, OUT_DIR, RAW_DIR, REPORT_PATH } from '../paths';

interface Page {
  count: number;
  products: unknown[];
}

async function readPages(dir: string): Promise<{ pages: Page[]; newest: Date }> {
  const pages: Page[] = [];
  let newest = new Date(0);
  for (const name of (await readdir(dir)).filter((n) => /^page-\d+\.json$/.test(n)).sort()) {
    const path = join(dir, name);
    pages.push(JSON.parse(await readFile(path, 'utf8')) as Page);
    const { mtime } = await stat(path);
    if (mtime > newest) newest = mtime;
  }
  return { pages, newest };
}

const usDir = join(RAW_DIR, queryLabel({ categories_tags: CATEGORY, countries_tags: 'en:united-states' }));
const globalDir = join(RAW_DIR, queryLabel({ categories_tags: CATEGORY }));
const us = await readPages(usDir);
const usProducts = us.pages.flatMap((p) => p.products);
const usCount = us.pages[0]?.count ?? 0;
if (usProducts.length < usCount) throw new Error(`US cache is incomplete (${usProducts.length} of ${usCount}); run npm run fetch first`);
const globalCategoryCount = (await readPages(globalDir).catch(() => null))?.pages[0]?.count ?? 0;

const normalized = normalizeAll(usProducts);
const usGroups = groupsInRegion(normalized.groups, US);
const usCatalog = toCatalog(usGroups);

const meta = {
  generatedAt: new Date().toISOString(),
  fetchedAt: us.newest.toISOString(),
  region: US,
  source: 'Open Food Facts (https://world.openfoodfacts.org), ODbL; images CC BY-SA, credited per image (D-07)',
  tags: 'factual only: discontinued from OFF obsolete flags, limited edition only when stated (D-33)',
};
await mkdir(OUT_DIR, { recursive: true });
await writeFile(join(OUT_DIR, 'catalog-us.json'), JSON.stringify({ meta, ...usCatalog }, null, 2));
await writeFile(join(OUT_DIR, 'ambiguous-gtins.json'), JSON.stringify(normalized.ambiguous, null, 2));
await writeFile(join(OUT_DIR, 'rejected.json'), JSON.stringify(normalized.rejected, null, 2));
const cleanup = cleanupReport(normalized.groups, usGroups);
await writeFile(join(OUT_DIR, 'cleanup-us.json'), JSON.stringify(cleanup, null, 2));

const usStats = computeStats('US', US, normalized, usGroups, usCatalog);
const existing = await readFile(REPORT_PATH, 'utf8').catch(() => null);
const coverage = { fetchedAt: meta.fetchedAt, globalCategoryCount, usCount, usFetched: usProducts.length };
await writeFile(REPORT_PATH, mergeReport(existing, renderGenerated(null, usStats, coverage)));

console.log(`US: ${usStats.drinks} drinks, ${usStats.brands} brands, ${usStats.barcodes} barcodes.`);
console.log(`Cleanup (#40): ${JSON.stringify(cleanup.barcodes)}; ${cleanup.removed.length} barcodes left the US set, ${cleanup.flagged.length} flagged, ${cleanup.fixed.length} fixed.`);
