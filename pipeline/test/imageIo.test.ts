import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderContactSheet } from '../src/images/contactSheet';
import { cachePath, downloadImage, type DownloadOptions } from '../src/images/download';
import { MODIFICATIONS, r2KeyFor, summarize, type ImageEntry, type ImageManifest } from '../src/images/manifest';
import { USER_AGENT } from '../src/off/client';
import { createLimiter } from '../src/off/rateLimiter';

const URL_A = 'https://images.openfoodfacts.org/images/products/008/123/400/0011/front_en.4.full.jpg';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'pipeline-img-'));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

function opts(fetchFn: typeof fetch): DownloadOptions {
  return { cacheDir: dir, limiter: createLimiter(0, async () => {}), fetchFn, sleep: async () => {} };
}

const jpeg = () => new Response(new Uint8Array([0xff, 0xd8, 0xff]), { headers: { 'content-type': 'image/jpeg' } });

describe('downloadImage', () => {
  it('only accepts Open Food Facts image URLs', () => {
    expect(cachePath(dir, URL_A)).toBe(join(dir, '008_123_400_0011_front_en.4.full.jpg'));
    expect(() => cachePath(dir, 'https://example.com/can.jpg')).toThrow(/Not an Open Food Facts image/);
    expect(() => cachePath(dir, 'http://images.openfoodfacts.org/images/products/1/front_en.1.full.jpg')).toThrow();
  });

  it('downloads once with the generic User-Agent, then serves the cache', async () => {
    const agents: (string | undefined)[] = [];
    const fn = (async (_url: string, init?: RequestInit) => {
      agents.push((init?.headers as Record<string, string>)['User-Agent']);
      return jpeg();
    }) as unknown as typeof fetch;
    expect([...(await downloadImage(URL_A, opts(fn)))]).toEqual([0xff, 0xd8, 0xff]);
    await downloadImage(URL_A, opts(fn));
    expect(agents).toEqual([USER_AGENT]);
  });

  it('retries server errors and gives up on a missing image', async () => {
    let calls = 0;
    const flaky = (async () => (++calls === 1 ? new Response('busy', { status: 503 }) : jpeg())) as unknown as typeof fetch;
    await downloadImage(URL_A, opts(flaky));
    expect(calls).toBe(2);

    let missing = 0;
    const gone = (async () => {
      missing++;
      return new Response('no', { status: 404 });
    }) as unknown as typeof fetch;
    await expect(downloadImage(URL_A.replace('0011', '0028'), opts(gone))).rejects.toThrow(/HTTP 404/);
    expect(missing).toBe(1);
  });

  it('refuses a response that is not an image', async () => {
    const html = (async () => new Response('<html>', { headers: { 'content-type': 'text/html' } })) as unknown as typeof fetch;
    await expect(downloadImage(URL_A, opts(html))).rejects.toThrow(/not an image/);
  });
});

function entry(overrides: Partial<ImageEntry>): ImageEntry {
  return {
    drinkKey: 'halden|citrus-rush|reg',
    drinkId: '00000000-0000-4000-8000-000000000001',
    source: 'openfoodfacts',
    author: 'fixture-photographer',
    license: 'CC-BY-SA-3.0',
    sourceUrl: 'https://world.openfoodfacts.org/product/0081234000011',
    originalUrl: URL_A,
    status: 'passed',
    reasons: [],
    error: null,
    quality: 0.8,
    metrics: null,
    file: 'processed/a.webp',
    sha256: 'x',
    r2Key: 'drinks/00000000-0000-4000-8000-000000000001.webp',
    modifications: MODIFICATIONS,
    ...overrides,
  };
}

const manifest: ImageManifest = {
  generatedAt: '2026-11-26T00:00:00.000Z',
  region: 'US',
  template: { width: 600, height: 900, canHeight: 780 },
  model: 'test',
  entries: {
    a: entry({}),
    b: entry({ drinkKey: 'b', status: 'rejected', reasons: ['blurry', 'cropped'], file: null, author: '<script>x</script>' }),
    c: entry({ drinkKey: 'c', status: 'rejected', reasons: ['blurry'], file: null }),
    d: entry({ drinkKey: 'd', status: 'error', error: 'Download failed', file: null }),
  },
};

describe('manifest', () => {
  it('counts outcomes and reasons', () => {
    expect(summarize(manifest)).toEqual({ total: 4, passed: 1, rejected: 2, errors: 1, byReason: { blurry: 2, cropped: 1 } });
  });

  it('keys R2 objects by drink id and content hash', () => {
    expect(r2KeyFor('abc', '0123456789abcdef')).toBe('drinks/abc-0123456789ab.webp');
    expect(r2KeyFor(null, '0123')).toBeNull();
  });
});

describe('contact sheet', () => {
  const html = renderContactSheet(manifest, new Map([['halden|citrus-rush|reg', 'Halden Citrus Rush']]), {
    original: () => 'original/a.jpg',
    processed: (e) => e.file,
  });

  it('shows the pass rate, reasons and credit', () => {
    expect(html).toContain('1 passed (25%)');
    expect(html).toContain('Halden Citrus Rush');
    expect(html).toContain('too blurry');
    expect(html).toContain('CC-BY-SA-3.0');
  });

  it('escapes text from Open Food Facts', () => {
    expect(html).not.toContain('<script>x</script>');
    expect(html).toContain('&lt;script&gt;x&lt;/script&gt;');
  });
});
