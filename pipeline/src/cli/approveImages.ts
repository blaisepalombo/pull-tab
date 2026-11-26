/**
 * Records the owner's approval of the current images-us.json (after reviewing review.html) in
 * pipeline/image-review.json. Usage: npm run images:approve -w pipeline
 * Veto single drinks first by adding them to `rejected` and rerunning images:process.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { MANIFEST_PATH, REVIEW_PATH } from '../images/paths';
import { EMPTY_REVIEW, parseReview, sha256 } from '../images/review';

const review = await readFile(REVIEW_PATH, 'utf8')
  .then(parseReview)
  .catch((err: NodeJS.ErrnoException) => {
    if (err.code === 'ENOENT') return EMPTY_REVIEW;
    throw err;
  });
const hash = sha256(await readFile(MANIFEST_PATH));
await writeFile(REVIEW_PATH, `${JSON.stringify({ ...review, approvedManifestSha256: hash }, null, 2)}\n`);
console.log(`Approved images-us.json ${hash.slice(0, 12)}… (${Object.keys(review.rejected).length} drinks vetoed). Commit image-review.json.`);
