import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fetchQuery, searchUrl, USER_AGENT, type FetchOptions } from '../src/off/client';
import { fetchCategoryByCountry } from '../src/off/partition';
import { createLimiter } from '../src/off/rateLimiter';
import { mergeReport, END, START } from '../src/report';

let cacheDir: string;
beforeEach(async () => {
  cacheDir = await mkdtemp(join(tmpdir(), 'pipeline-test-'));
});
afterEach(async () => {
  await rm(cacheDir, { recursive: true, force: true });
});

const noSleep = async () => {};
const page = (count: number, codes: string[]) => JSON.stringify({ count, page: 1, page_size: 100, products: codes.map((code) => ({ code })) });

function fakeFetch(responses: (() => Response)[]) {
  const calls: { url: string; ua: string | undefined }[] = [];
  const fn = (async (url: string, init?: RequestInit) => {
    calls.push({ url, ua: (init?.headers as Record<string, string> | undefined)?.['User-Agent'] });
    const next = responses.shift();
    if (!next) throw new Error('unexpected request');
    return next();
  }) as unknown as typeof fetch;
  return { fn, calls };
}

function opts(fetchFn: typeof fetch, extra: Partial<FetchOptions> = {}): FetchOptions {
  return { cacheDir, limiter: createLimiter(0, noSleep), fetchFn, sleep: noSleep, ...extra };
}

describe('fetchQuery', () => {
  it('pages through results with the generic User-Agent and caches each page', async () => {
    const { fn, calls } = fakeFetch([
      () => new Response(page(150, ['1', '2'])),
      () => new Response(page(150, ['3'])),
    ]);
    const result = await fetchQuery({ categories_tags: 'en:energy-drinks' }, opts(fn));
    expect(result).toEqual({ count: 150, products: [{ code: '1' }, { code: '2' }, { code: '3' }], truncated: false });
    expect(calls.map((c) => new URL(c.url).searchParams.get('page'))).toEqual(['1', '2']);
    expect(calls.every((c) => c.ua === USER_AGENT)).toBe(true);
    expect(USER_AGENT).not.toMatch(/@/);

    const offline = await fetchQuery({ categories_tags: 'en:energy-drinks' }, opts(fakeFetch([]).fn, { offline: true }));
    expect(offline.products).toHaveLength(3);
  });

  it('retries rate-limited and HTML responses, then succeeds', async () => {
    const logs: string[] = [];
    const { fn, calls } = fakeFetch([
      () => new Response('slow down', { status: 429 }),
      () => new Response('<!DOCTYPE html>', { status: 200 }),
      () => new Response(page(1, ['1'])),
    ]);
    const result = await fetchQuery({ categories_tags: 'x' }, opts(fn, { log: (m) => logs.push(m) }));
    expect(result.products).toEqual([{ code: '1' }]);
    expect(calls).toHaveLength(3);
    expect(logs.filter((l) => l.includes('retry'))).toHaveLength(2);
  });

  it('fails fast on a permanent HTTP error', async () => {
    const { fn } = fakeFetch([() => new Response('no', { status: 401 })]);
    await expect(fetchQuery({ categories_tags: 'x' }, opts(fn))).rejects.toThrow('HTTP 401');
  });

  it('stops at OFF’s 10-page limit and reports truncation', async () => {
    const { fn, calls } = fakeFetch(Array.from({ length: 10 }, () => () => new Response(page(2500, ['1']))));
    const result = await fetchQuery({ categories_tags: 'x' }, opts(fn));
    expect(calls).toHaveLength(10);
    expect(result.truncated).toBe(true);
  });

  it('refuses to go online in offline mode with no cache', async () => {
    await expect(fetchQuery({ categories_tags: 'x' }, opts(fakeFetch([]).fn, { offline: true }))).rejects.toThrow('No cached data');
    expect(await readdir(cacheDir)).toEqual([]);
  });

  it('requests only the needed fields, sorted by code', () => {
    const url = new URL(searchUrl({ categories_tags: 'en:energy-drinks', countries_tags: 'en:france' }, 3));
    expect(url.searchParams.get('countries_tags')).toBe('en:france');
    expect(url.searchParams.get('page')).toBe('3');
    expect(url.searchParams.get('fields')).toContain('nutriments');
    expect(url.searchParams.get('sort_by')).toBe('code');
  });
});

describe('fetchCategoryByCountry', () => {
  it('splits a country over the limit by Nutri-Score grade', async () => {
    const responses: (() => Response)[] = [
      () => new Response(page(5, ['u1'])), // unfiltered
      () => new Response(page(1, ['us1'])), // US
      ...Array.from({ length: 10 }, () => () => new Response(page(1200, ['fr']))), // France, truncated
      ...Array.from({ length: 7 }, (_, i) => () => new Response(page(1, [`fr-${i}`]))), // one per grade
    ];
    const { fn, calls } = fakeFetch(responses);
    const { log, products } = await fetchCategoryByCountry('en:energy-drinks', ['en:united-states', 'en:france'], opts(fn));
    expect(calls).toHaveLength(19);
    expect(log.filter((l) => l.query['nutrition_grades_tags'])).toHaveLength(7);
    expect(products).toHaveLength(1 + 1 + 10 + 7);
  });
});

describe('rate limiter', () => {
  it('spaces calls by the minimum interval', async () => {
    let now = 0;
    const waits: number[] = [];
    const limiter = createLimiter(
      1000,
      async (ms) => {
        waits.push(ms);
        now += ms;
      },
      () => now,
    );
    await limiter.wait();
    await limiter.wait();
    now += 300;
    await limiter.wait();
    expect(waits).toEqual([1000, 700]);
  });
});

describe('mergeReport', () => {
  it('replaces only the generated block', () => {
    const existing = `# Title\n\nAnalysis.\n\n${START}\nold numbers\n${END}\n\nMore notes.\n`;
    const merged = mergeReport(existing, `${START}\nnew numbers\n${END}`);
    expect(merged).toBe(`# Title\n\nAnalysis.\n\n${START}\nnew numbers\n${END}\n\nMore notes.\n`);
  });

  it('creates a report when there is none', () => {
    expect(mergeReport(null, 'X')).toContain('X');
  });
});
