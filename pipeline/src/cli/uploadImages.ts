/**
 * Uploads passed card images to the R2 bucket `pull-tab-images` (never any bagspec-* resource).
 * Usage: npm run images:upload -w pipeline                # dry run: lists what would be uploaded
 *        npm run images:upload -w pipeline -- --reviewed  # uploads, after the owner has approved
 *                                                          # the contact sheet
 * Uploads go through `wrangler r2 object put --remote`, so the owner's wrangler login is used.
 * Only entries with status 'passed', a drink id and a file whose SHA-256 still matches are sent.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ImageManifest } from '../images/manifest';
import { IMAGES_DIR, MANIFEST_PATH } from '../images/paths';
import { PIPELINE_DIR } from '../paths';

export const BUCKET = 'pull-tab-images';
if (!BUCKET.startsWith('pull-tab-') || BUCKET.includes('bagspec')) throw new Error(`Refusing to upload to ${BUCKET}`);

const reviewed = process.argv.includes('--reviewed');
const manifest = JSON.parse(await readFile(MANIFEST_PATH, 'utf8')) as ImageManifest;
const ready = Object.values(manifest.entries).filter((e) => e.status === 'passed' && e.file && e.r2Key && e.sha256);

for (const e of ready) {
  const bytes = await readFile(join(IMAGES_DIR, e.file!));
  if (createHash('sha256').update(bytes).digest('hex') !== e.sha256) throw new Error(`${e.file} changed since processing; rerun images:process`);
}

console.log(`${ready.length} passed images ready for ${BUCKET}.`);
if (!reviewed) {
  for (const e of ready.slice(0, 10)) console.log(`  would upload ${e.file} → ${BUCKET}/${e.r2Key}`);
  console.log('Dry run. After the owner approves the contact sheet, rerun with -- --reviewed.');
  process.exit(0);
}

for (const [i, e] of ready.entries()) {
  execFileSync(
    'npx',
    ['wrangler', 'r2', 'object', 'put', `${BUCKET}/${e.r2Key}`, `--file=${join(IMAGES_DIR, e.file!)}`, '--content-type=image/webp', '--remote'],
    { cwd: join(PIPELINE_DIR, '..', 'apps', 'api'), stdio: ['ignore', 'ignore', 'inherit'], shell: process.platform === 'win32' },
  );
  if ((i + 1) % 25 === 0) console.log(`  ${i + 1}/${ready.length}`);
}
console.log(`Uploaded ${ready.length} images to ${BUCKET}.`);
