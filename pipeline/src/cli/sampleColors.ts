/**
 * Samples can colors from every cached US front photo, including photos the image gate rejected,
 * and writes data/out/colors-us.json (#28). The catalog load reads it (`load-catalog:local`).
 * Usage: npm run images:fetch -w pipeline && npm run colors:sample -w pipeline
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { colorsFromPhoto } from '../colors/fromPhoto';
import { colorSkipReason } from '../colors/eligibility';
import type { ColorManifest, SampledEntry } from '../colors/manifest';
import type { ImageManifest } from '../images/manifest';
import { EMPTY_REVIEW, parseReview } from '../images/review';
import { cachePath } from '../images/download';
import { MANIFEST_PATH, MODELS_DIR, ORIGINALS_DIR, REVIEW_PATH } from '../images/paths';
import { createSegmenter, MODEL_NAME } from '../images/segment';
import { OUT_DIR } from '../paths';
import type { Catalog } from '../types';

const catalog = JSON.parse(await readFile(join(OUT_DIR, 'catalog-us.json'), 'utf8')) as Catalog;
const segment = await createSegmenter(join(MODELS_DIR, 'isnet-general-use.onnx'));
// The owner's vetoes (committed) and the gate's verdicts (images:process) say which photos show
// something other than the can's front; those aren't sampled. Vetoes apply even before the gate has run.
const orNothing = <T>(fallback: T) => (err: NodeJS.ErrnoException): T => {
  if (err.code === 'ENOENT') return fallback;
  throw err;
};
const gate = await readFile(MANIFEST_PATH, 'utf8')
  .then((t) => (JSON.parse(t) as ImageManifest).entries)
  .catch(orNothing<ImageManifest['entries']>({}));
const review = await readFile(REVIEW_PATH, 'utf8').then(parseReview).catch(orNothing(EMPTY_REVIEW));
if (Object.keys(gate).length === 0) console.log('No images-us.json: only owner vetoes are applied (run images:process to also skip back labels and packs).');
const colors: Record<string, SampledEntry> = {};
const skipped: Record<string, string> = {};
const drinks = catalog.drinks.filter((d) => d.image !== null);

for (const [i, d] of drinks.entries()) {
  const skip = colorSkipReason(d.key, d.image!.url, gate[d.key], review);
  if (skip) {
    skipped[d.key] = skip;
    continue;
  }
  let bytes: Buffer;
  try {
    bytes = await readFile(cachePath(ORIGINALS_DIR, d.image!.url));
  } catch {
    skipped[d.key] = 'photo not cached (run images:fetch)';
    continue;
  }
  try {
    const sampled = await colorsFromPhoto(bytes, segment);
    if (sampled) colors[d.key] = { ...sampled, imageUrl: d.image!.url };
    else skipped[d.key] = 'no can found in the photo';
  } catch (err) {
    skipped[d.key] = err instanceof Error ? err.message : String(err);
  }
  if ((i + 1) % 50 === 0) console.log(`${i + 1}/${drinks.length}`);
}

const manifest: ColorManifest = { generatedAt: new Date().toISOString(), model: MODEL_NAME, colors, skipped };
await writeFile(join(OUT_DIR, 'colors-us.json'), JSON.stringify(manifest, null, 2));
console.log(
  `Sampled ${Object.keys(colors).length} of ${catalog.drinks.length} drinks from photos; ${Object.keys(skipped).length} photos skipped; ` +
    `${catalog.drinks.length - drinks.length} drinks have no photo and use keyword or brand colors.`,
);
