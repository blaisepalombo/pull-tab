import { describe, expect, it } from 'vitest';
import { MODIFICATIONS, type ImageEntry, type ImageManifest } from '../src/images/manifest';
import { applyReview, EMPTY_REVIEW, parseReview, selectUploads, sha256 } from '../src/images/review';

function entry(key: string, overrides: Partial<ImageEntry> = {}): ImageEntry {
  return {
    drinkKey: key,
    drinkId: `id-${key}`,
    source: 'openfoodfacts',
    author: 'someone',
    license: 'CC-BY-SA-3.0',
    sourceUrl: 'https://world.openfoodfacts.org/product/1',
    originalUrl: 'https://images.openfoodfacts.org/images/products/1/front_en.1.full.jpg',
    status: 'passed',
    reasons: [],
    error: null,
    quality: 0.9,
    metrics: null,
    file: `processed/id-${key}.webp`,
    sha256: 'abc',
    r2Key: `drinks/id-${key}.webp`,
    modifications: MODIFICATIONS,
    ...overrides,
  };
}

const manifest: ImageManifest = {
  generatedAt: 'x',
  region: 'US',
  template: { width: 600, height: 900, canHeight: 780 },
  model: 'test',
  entries: {
    a: entry('a'),
    b: entry('b'),
    c: entry('c', { status: 'rejected', reasons: ['blurry'], file: null, r2Key: null, sha256: null }),
    d: entry('d', { drinkId: null, r2Key: null }),
  },
};
const hash = sha256(JSON.stringify(manifest));

describe('owner review', () => {
  it('marks a vetoed drink rejected with the owner reason and no upload target', () => {
    const review = { approvedManifestSha256: null, rejected: { a: 'hand on the lid' } };
    expect(applyReview(entry('a'), review)).toMatchObject({ status: 'rejected', reasons: ['owner_rejected'], file: null, r2Key: null, sha256: null });
    expect(applyReview(entry('b'), review)).toEqual(entry('b'));
  });

  it('uploads nothing until the owner approved this exact manifest', () => {
    expect(() => selectUploads(manifest, hash, EMPTY_REVIEW)).toThrow(/No approved manifest/);
    expect(() => selectUploads(manifest, hash, { approvedManifestSha256: sha256('other'), rejected: {} })).toThrow(/changed since it was approved/);
  });

  it('uploads only passed, approved, non-vetoed entries with a drink id', () => {
    const picked = selectUploads(manifest, hash, { approvedManifestSha256: hash, rejected: { b: 'tilted' } });
    expect(picked.map((e) => e.drinkKey)).toEqual(['a']);
  });

  it('validates the review file', () => {
    expect(parseReview('{}')).toEqual(EMPTY_REVIEW);
    expect(() => parseReview('{"approvedManifestSha256":"nope"}')).toThrow(/SHA-256/);
    expect(() => parseReview('{"rejected":[]}')).toThrow(/rejected/);
    expect(() => parseReview('{"rejected":{"x":true}}')).toThrow(/rejected/);
  });
});
