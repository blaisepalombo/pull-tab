/**
 * Downloads Open Food Facts photos into a local cache, one at a time and rate-limited, with a
 * generic User-Agent (no contact details). Only images.openfoodfacts.org URLs are accepted:
 * never brand or retailer sites.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { USER_AGENT } from '../off/client';
import { realSleep, type Limiter, type Sleep } from '../off/rateLimiter';

const ALLOWED_HOST = 'images.openfoodfacts.org';
const MAX_TRIES = 5;

/** Cache file for an OFF image URL: its path under the host, flattened. */
export function cachePath(cacheDir: string, url: string): string {
  const u = new URL(url);
  if (u.protocol !== 'https:' || u.hostname !== ALLOWED_HOST) throw new Error(`Not an Open Food Facts image: ${url}`);
  const name = u.pathname.replace(/^\/images\/products\//, '').replace(/[^a-zA-Z0-9.]+/g, '_');
  return join(cacheDir, name);
}

export interface DownloadOptions {
  cacheDir: string;
  limiter: Limiter;
  fetchFn?: typeof fetch;
  sleep?: Sleep;
  log?: (msg: string) => void;
}

/** The image bytes, from the cache or downloaded once. Throws after repeated failures. */
export async function downloadImage(url: string, opts: DownloadOptions): Promise<Buffer> {
  const path = cachePath(opts.cacheDir, url);
  try {
    return await readFile(path);
  } catch {
    // not cached yet
  }
  const fetchFn = opts.fetchFn ?? fetch;
  const sleep = opts.sleep ?? realSleep;
  let last = '';
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    if (attempt > 0) await sleep(Math.min(60_000, 5_000 * 2 ** (attempt - 1)));
    await opts.limiter.wait();
    try {
      // No redirects: a redirect could lead off the allowed host.
      const res = await fetchFn(url, { headers: { 'User-Agent': USER_AGENT }, redirect: 'error' });
      if (res.ok) {
        const type = res.headers.get('content-type') ?? '';
        if (!type.startsWith('image/')) throw new Error(`not an image (${type || 'no content type'})`);
        const bytes = Buffer.from(await res.arrayBuffer());
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, bytes);
        return bytes;
      }
      last = `HTTP ${res.status}`;
      if (res.status === 404 || res.status === 410) break;
    } catch (err) {
      last = err instanceof Error ? err.message : String(err);
    }
    opts.log?.(`  retry ${attempt + 1}: ${url}: ${last}`);
  }
  throw new Error(`Download failed: ${url}: ${last}`);
}
