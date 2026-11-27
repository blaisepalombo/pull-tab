/**
 * Samples can colors from every cached US front photo, including photos the image gate rejected,
 * and writes data/out/colors-us.json (#28). The catalog load reads it (`load-catalog:local`).
 * Usage: npm run images:fetch -w pipeline && npm run colors:sample -w pipeline
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { colorsFromPhoto } from '../colors/fromPhoto';
import type { ColorManifest } from '../colors/manifest';
import type { CanColors } from '../colors/sample';
import { cachePath } from '../images/download';
import { MODELS_DIR, ORIGINALS_DIR } from '../images/paths';
import { createSegmenter, MODEL_NAME } from '../images/segment';
import { OUT_DIR } from '../paths';
import type { Catalog } from '../types';

const catalog = JSON.parse(await readFile(join(OUT_DIR, 'catalog-us.json'), 'utf8')) as Catalog;
const segment = await createSegmenter(join(MODELS_DIR, 'isnet-general-use.onnx'));
const colors: Record<string, CanColors> = {};
const skipped: Record<string, string> = {};
const drinks = catalog.drinks.filter((d) => d.image !== null);

for (const [i, d] of drinks.entries()) {
  let bytes: Buffer;
  try {
    bytes = await readFile(cachePath(ORIGINALS_DIR, d.image!.url));
  } catch {
    skipped[d.key] = 'photo not cached (run images:fetch)';
    continue;
  }
  try {
    const sampled = await colorsFromPhoto(bytes, segment);
    if (sampled) colors[d.key] = sampled;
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
