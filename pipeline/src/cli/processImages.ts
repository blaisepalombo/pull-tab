/**
 * Runs every cached US front photo through background removal, the quality gate and framing.
 * Writes data/images/processed/<drinkId>.webp (passed), data/images/review/<drinkId>.webp
 * (rejected cutouts, for the sheet only), data/out/images-us.json and data/images/review.html.
 * Usage: npm run images:fetch -w pipeline && npm run images:process -w pipeline [-- --limit 40]
 * Nothing is uploaded; see images:upload.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, join, relative } from 'node:path';
import { notACan } from '../images/appearance';
import { renderContactSheet } from '../images/contactSheet';
import { cachePath } from '../images/download';
import { CARD_TEMPLATE } from '../images/framing';
import { MODIFICATIONS, r2KeyFor, summarize, type ImageEntry, type ImageManifest } from '../images/manifest';
import { IMAGES_DIR, MANIFEST_PATH, MODELS_DIR, ORIGINALS_DIR, PROCESSED_DIR, REVIEW_PATH, SHEET_PATH } from '../images/paths';
import { applyReview, EMPTY_REVIEW, parseReview } from '../images/review';
import { processPhoto } from '../images/process';
import { createSegmenter, MODEL_NAME } from '../images/segment';
import { parseNumberFile } from '../load/catalogNumbers';
import { OUT_DIR, PIPELINE_DIR } from '../paths';
import type { Catalog } from '../types';

const REVIEW_DIR = join(IMAGES_DIR, 'review');
const limitArg = process.argv.indexOf('--limit');
const limit = limitArg > 0 ? Number(process.argv[limitArg + 1]) : Infinity;
if (!(limit > 0)) throw new Error('--limit needs a positive number');

const catalog = JSON.parse(await readFile(join(OUT_DIR, 'catalog-us.json'), 'utf8')) as Catalog;
const numbers = parseNumberFile(await readFile(join(PIPELINE_DIR, 'catalog-numbers.json'), 'utf8'));
const brandName = new Map(catalog.brands.map((b) => [b.key, b.name]));
const names = new Map(catalog.drinks.map((d) => [d.key, `${brandName.get(d.brandKey) ?? d.brandKey} ${d.flavor}${d.sugarFree ? ' (sugar-free)' : ''}`]));
// The photo's own barcode (its OFF product page) tells whether it shows a multipack (D-02).
const packByCode = new Map(catalog.variants.map((v) => [v.offCode, v.packCount]));
const packCountFor = (sourceUrl: string) => packByCode.get(sourceUrl.split('/').pop() ?? '') ?? 1;
const segment = await createSegmenter(join(MODELS_DIR, 'isnet-general-use.onnx'));
// Start clean, so files from an earlier run can't sit next to this run's results.
await rm(PROCESSED_DIR, { recursive: true, force: true });
await rm(REVIEW_DIR, { recursive: true, force: true });
await mkdir(PROCESSED_DIR, { recursive: true });
await mkdir(REVIEW_DIR, { recursive: true });
// Only a missing file means no review yet; a malformed one must stop the run, or vetoes would be dropped.
const review = await readFile(REVIEW_PATH, 'utf8')
  .then(parseReview)
  .catch((err: NodeJS.ErrnoException) => {
    if (err.code === 'ENOENT') return EMPTY_REVIEW;
    throw err;
  });

const drinks = catalog.drinks.filter((d) => d.image !== null).slice(0, limit);
const entries: Record<string, ImageEntry> = {};
const reviewFiles = new Map<string, string>();
for (const [i, d] of drinks.entries()) {
  const image = d.image!;
  const drinkId = numbers.drinks[d.key]?.id ?? null;
  const fileStem = drinkId ?? d.key.replace(/[^a-z0-9]+/gi, '-');
  const base: ImageEntry = {
    drinkKey: d.key,
    drinkId,
    source: 'openfoodfacts',
    author: image.author,
    license: image.license,
    sourceUrl: image.sourceUrl ?? image.url,
    originalUrl: image.url,
    status: 'error',
    reasons: [],
    error: null,
    quality: 0,
    metrics: null,
    file: null,
    sha256: null,
    r2Key: null,
    modifications: MODIFICATIONS,
  };
  try {
    const { gate, webp } = await processPhoto(await readFile(cachePath(ORIGINALS_DIR, image.url)), segment, {
      packCount: packCountFor(image.sourceUrl ?? ''),
      notACan: notACan(d.flavor, catalog.variants.filter((v) => v.drinkKey === d.key).map((v) => v.sizeMl)),
    });
    const vetoed = d.key in review.rejected;
    const entry: ImageEntry = { ...base, status: gate.pass ? 'passed' : 'rejected', reasons: gate.reasons, quality: gate.quality, metrics: gate.metrics };
    if (webp && gate.pass && !vetoed) {
      const file = `processed/${fileStem}.webp`;
      await writeFile(join(IMAGES_DIR, file), webp);
      const hash = createHash('sha256').update(webp).digest('hex');
      Object.assign(entry, { file, sha256: hash, r2Key: r2KeyFor(drinkId, hash) });
    } else if (webp) {
      const file = `review/${fileStem}.webp`;
      await writeFile(join(IMAGES_DIR, file), webp);
      reviewFiles.set(d.key, file);
    }
    entries[d.key] = applyReview(entry, review);
  } catch (err) {
    entries[d.key] = { ...base, error: err instanceof Error ? err.message : String(err) };
  }
  if ((i + 1) % 25 === 0) console.log(`${i + 1}/${drinks.length}`);
}

const manifest: ImageManifest = {
  generatedAt: new Date().toISOString(),
  region: 'US',
  template: { width: CARD_TEMPLATE.width, height: CARD_TEMPLATE.height, canHeight: CARD_TEMPLATE.canHeight },
  model: MODEL_NAME,
  entries,
};
await writeFile(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
await writeFile(
  SHEET_PATH,
  renderContactSheet(manifest, names, {
    original: (e) => relative(IMAGES_DIR, cachePath(ORIGINALS_DIR, e.originalUrl)).replace(/\\/g, '/'),
    processed: (e) => e.file ?? reviewFiles.get(e.drinkKey) ?? null,
  }),
);

const s = summarize(manifest);
console.log(`Processed ${s.total}: ${s.passed} passed (${Math.round((s.passed / Math.max(1, s.total)) * 1000) / 10}%), ${s.rejected} rejected, ${s.errors} errors.`);
console.log(`Reasons: ${JSON.stringify(s.byReason)}`);
console.log(`Manifest: ${MANIFEST_PATH}\nReview sheet: ${SHEET_PATH} (${basename(SHEET_PATH)})`);
