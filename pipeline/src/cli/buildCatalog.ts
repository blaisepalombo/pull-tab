/**
 * Builds the normalized catalog and the report from the cached raw pages (no network).
 * Usage: npm run build-catalog -w pipeline
 *
 * Writes data/out/catalog-us.json, catalog-all.json, ambiguous-gtins.json,
 * rejected.json and the generated block of docs/catalog-report.md.
 */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { groupsInRegion, normalizeAll, toCatalog } from '../build';
import { US } from '../normalize/countries';
import { mergeReport, renderGenerated, type Coverage } from '../report';
import { computeStats } from '../stats';
import { OUT_DIR, RAW_DIR, REPORT_PATH } from '../paths';

async function readAllPages(dir: string): Promise<unknown[]> {
  const products: unknown[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile() || !/^page-\d+\.json$/.test(entry.name)) continue;
    const page = JSON.parse(await readFile(join(entry.parentPath, entry.name), 'utf8')) as { products?: unknown[] };
    products.push(...(page.products ?? []));
  }
  return products;
}

async function readOptional(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8');
  } catch {
    return null;
  }
}

interface Manifest {
  fetchedAt: string;
  categoryCount: number;
  queries: { truncated: boolean }[];
  variants: { category: string; count: number }[];
}

const manifest = JSON.parse(await readFile(join(RAW_DIR, 'manifest.json'), 'utf8')) as Manifest;
const normalized = normalizeAll(await readAllPages(RAW_DIR));
const usGroups = groupsInRegion(normalized.groups, US);
const allCatalog = toCatalog(normalized.groups);
const usCatalog = toCatalog(usGroups);

const generatedAt = new Date().toISOString();
const meta = {
  generatedAt,
  source: 'Open Food Facts (https://world.openfoodfacts.org), ODbL; images CC BY-SA, credited per image (D-07)',
  fetchedAt: manifest.fetchedAt,
};
await mkdir(OUT_DIR, { recursive: true });
await writeFile(join(OUT_DIR, 'catalog-us.json'), JSON.stringify({ meta: { ...meta, region: US }, ...usCatalog }, null, 2));
await writeFile(join(OUT_DIR, 'catalog-all.json'), JSON.stringify({ meta, ...allCatalog }, null, 2));
await writeFile(join(OUT_DIR, 'ambiguous-gtins.json'), JSON.stringify(normalized.ambiguous, null, 2));
await writeFile(join(OUT_DIR, 'rejected.json'), JSON.stringify(normalized.rejected, null, 2));

const coverage: Coverage = {
  fetchedAt: manifest.fetchedAt,
  categoryCount: manifest.categoryCount,
  uniqueFetched: normalized.inputCount,
  truncatedQueries: manifest.queries.filter((q) => q.truncated).length,
  variantCategories: manifest.variants,
};
const allStats = computeStats('All regions', null, normalized, normalized.groups, allCatalog);
const usStats = computeStats('US', US, normalized, usGroups, usCatalog);
await writeFile(REPORT_PATH, mergeReport(await readOptional(REPORT_PATH), renderGenerated(allStats, usStats, coverage)));

console.log(
  `US: ${usStats.drinks} drinks, ${usStats.brands} brands, ${usStats.barcodes} barcodes. ` +
    `All: ${allStats.drinks} drinks, ${allStats.brands} brands, ${allStats.barcodes} barcodes.`,
);
