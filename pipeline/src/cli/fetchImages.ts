/**
 * Downloads the Open Food Facts front photo of every US drink that has one into
 * data/images/original (gitignored), one request a second. Cached files are reused.
 * Usage: npm run images:fetch -w pipeline
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { downloadImage } from '../images/download';
import { ORIGINALS_DIR } from '../images/paths';
import { createLimiter } from '../off/rateLimiter';
import { OUT_DIR } from '../paths';
import type { Catalog } from '../types';

const catalog = JSON.parse(await readFile(join(OUT_DIR, 'catalog-us.json'), 'utf8')) as Catalog;
const limiter = createLimiter(1_000);
const withImage = catalog.drinks.filter((d) => d.image !== null);
let failed = 0;
for (const [i, d] of withImage.entries()) {
  try {
    await downloadImage(d.image!.url, { cacheDir: ORIGINALS_DIR, limiter, log: console.log });
  } catch (err) {
    failed++;
    console.log(`  ${d.key}: ${err instanceof Error ? err.message : String(err)}`);
  }
  if ((i + 1) % 50 === 0) console.log(`${i + 1}/${withImage.length}`);
}
console.log(`Done: ${withImage.length - failed} of ${withImage.length} photos cached, ${failed} failed.`);
