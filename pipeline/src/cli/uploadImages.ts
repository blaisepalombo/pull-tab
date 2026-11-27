/**
 * Uploads passed card images to the R2 bucket `pull-tab-images` (never any bagspec-* resource).
 * Usage: npm run images:upload -w pipeline                # dry run: lists what would be uploaded
 *        npm run images:upload -w pipeline -- --reviewed  # uploads
 * Only the manifest the owner approved (`npm run images:approve`) is accepted, owner-vetoed drinks
 * in pipeline/image-review.json are skipped, and each file's SHA-256 must still match the manifest.
 * Uploads go through `wrangler r2 object put --remote`, so the owner's wrangler login is used.
 */
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ImageManifest } from '../images/manifest';
import { IMAGES_DIR, MANIFEST_PATH, REVIEW_PATH } from '../images/paths';
import { parseReview, selectUploads, sha256 } from '../images/review';
import { PIPELINE_DIR } from '../paths';

export const BUCKET = 'pull-tab-images';
if (!BUCKET.startsWith('pull-tab-') || BUCKET.includes('bagspec')) throw new Error(`Refusing to upload to ${BUCKET}`);

const reviewed = process.argv.includes('--reviewed');
const manifestBytes = await readFile(MANIFEST_PATH);
const manifest = JSON.parse(manifestBytes.toString('utf8')) as ImageManifest;
const review = parseReview(await readFile(REVIEW_PATH, 'utf8'));
const ready = selectUploads(manifest, sha256(manifestBytes), review);

for (const e of ready) {
  if (sha256(await readFile(join(IMAGES_DIR, e.file!))) !== e.sha256) throw new Error(`${e.file} changed since processing; rerun images:process`);
}

console.log(`${ready.length} approved images ready for ${BUCKET}.`);
if (!reviewed) {
  for (const e of ready.slice(0, 10)) console.log(`  would upload ${e.file} → ${BUCKET}/${e.r2Key}`);
  console.log('Dry run. Rerun with -- --reviewed to upload.');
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
