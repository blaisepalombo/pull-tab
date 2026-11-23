/**
 * Polite Open Food Facts search client: one request at a time, rate-limited,
 * generic User-Agent with no contact details, every page cached on disk.
 *
 * OFF serves anonymous clients only the first 10 pages (1,000 results) of a search,
 * so callers split large result sets into smaller queries (see `partition.ts`).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { OFF_FIELDS, OffSearchPage } from './schema';
import { realSleep, type Limiter, type Sleep } from './rateLimiter';

export const USER_AGENT = 'PullTab-pipeline/0.1';
export const SEARCH_URL = 'https://world.openfoodfacts.org/api/v2/search';
export const PAGE_SIZE = 100;
/** Deepest page OFF serves without an account. */
export const MAX_PAGES = 10;
export const MAX_RESULTS = PAGE_SIZE * MAX_PAGES;
const MAX_TRIES = 9;
const BACKOFF_MAX_MS = 120_000;
const BACKOFF_BASE_MS = 20_000;

export interface FetchOptions {
  cacheDir: string;
  limiter: Limiter;
  refresh?: boolean;
  offline?: boolean;
  fetchFn?: typeof fetch;
  sleep?: Sleep;
  log?: (msg: string) => void;
}

/** Search filters, e.g. `{ categories_tags: 'en:energy-drinks', countries_tags: 'en:france' }`. */
export type SearchQuery = Record<string, string>;

export interface QueryResult {
  count: number;
  products: unknown[];
  /** True when `count` is over what OFF will page through, so some products are missing. */
  truncated: boolean;
}

export function searchUrl(query: SearchQuery, page: number): string {
  const params = new URLSearchParams({
    ...query,
    page: String(page),
    page_size: String(PAGE_SIZE),
    sort_by: 'code',
    fields: OFF_FIELDS.join(','),
  });
  return `${SEARCH_URL}?${params.toString()}`;
}

export function queryLabel(query: SearchQuery): string {
  return Object.entries(query)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k.replace(/_tags$/, '')}-${v}`)
    .join('__')
    .replace(/[^a-z0-9_]+/gi, '-');
}

export function pagePath(cacheDir: string, query: SearchQuery, page: number): string {
  return join(cacheDir, queryLabel(query), `page-${String(page).padStart(3, '0')}.json`);
}

async function readCached(path: string): Promise<OffSearchPage | null> {
  try {
    return OffSearchPage.parse(JSON.parse(await readFile(path, 'utf8')));
  } catch {
    return null;
  }
}

function safeJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

class PermanentHttpError extends Error {}

/** GETs one page, retrying with exponential backoff on 429, 5xx, network errors and non-JSON bodies. */
async function fetchPage(url: string, opts: FetchOptions): Promise<OffSearchPage> {
  const fetchFn = opts.fetchFn ?? fetch;
  const sleep = opts.sleep ?? realSleep;
  let lastError = '';
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    if (attempt > 0) {
      opts.log?.(`  retry ${attempt}/${MAX_TRIES - 1}: ${lastError}`);
      await sleep(Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** (attempt - 1)));
    }
    await opts.limiter.wait();
    try {
      const res = await fetchFn(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } });
      const body = await res.text();
      if (!res.ok) {
        lastError = `HTTP ${res.status}`;
        if (res.status !== 429 && res.status < 500) throw new PermanentHttpError(`${lastError} for ${url}`);
        continue;
      }
      // OFF answers some rate-limited requests with a 200 HTML page.
      const parsed = OffSearchPage.safeParse(safeJson(body));
      if (parsed.success) return parsed.data;
      lastError = 'response was not a search page (likely rate limited)';
    } catch (err) {
      if (err instanceof PermanentHttpError) throw err;
      lastError = err instanceof Error ? err.message : String(err);
    }
  }
  throw new Error(`Giving up on ${url}: ${lastError}`);
}

/** Every product a query returns (up to OFF's 1,000-result limit), from the cache where possible. */
export async function fetchQuery(query: SearchQuery, opts: FetchOptions): Promise<QueryResult> {
  const products: unknown[] = [];
  let count = 0;
  let pageCount = 1;
  for (let page = 1; page <= pageCount; page++) {
    const path = pagePath(opts.cacheDir, query, page);
    let data = opts.refresh ? null : await readCached(path);
    if (data === null) {
      if (opts.offline) throw new Error(`No cached data for ${queryLabel(query)} page ${page}; run npm run fetch first`);
      data = await fetchPage(searchUrl(query, page), opts);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, JSON.stringify(data));
      opts.log?.(`${queryLabel(query)} page ${page}: ${data.products.length} products (of ${data.count})`);
    }
    count = data.count;
    pageCount = Math.min(MAX_PAGES, Math.ceil(count / PAGE_SIZE));
    products.push(...data.products);
  }
  return { count, products, truncated: count > MAX_RESULTS };
}
