import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fetchQuery, type FetchOptions } from '../src/off/client';
import { createLimiter } from '../src/off/rateLimiter';
import { renderGenerated, TARGET_BRANDS, TARGET_DRINKS } from '../src/report';
import type { ScopeStats } from '../src/stats';

let cacheDir: string;
beforeEach(async () => {
  cacheDir = await mkdtemp(join(tmpdir(), 'pipeline-fail-'));
});
afterEach(async () => {
  await rm(cacheDir, { recursive: true, force: true });
});

const noSleep = async () => {};
const page = (codes: string[]) => JSON.stringify({ count: codes.length, page: 1, page_size: 100, products: codes.map((code) => ({ code })) });

function opts(fetchFn: typeof fetch, extra: Partial<FetchOptions> = {}): FetchOptions {
  return { cacheDir, limiter: createLimiter(0, noSleep), fetchFn, sleep: noSleep, ...extra };
}

describe('fetchQuery failure paths', () => {
  it('gives up after repeated 503s', async () => {
    let calls = 0;
    const fn = (async () => {
      calls++;
      return new Response('busy', { status: 503 });
    }) as unknown as typeof fetch;
    await expect(fetchQuery({ categories_tags: 'x' }, opts(fn))).rejects.toThrow(/Giving up .*HTTP 503/);
    expect(calls).toBe(9);
  });

  it('retries after a network error', async () => {
    let calls = 0;
    const fn = (async () => {
      calls++;
      if (calls === 1) throw new Error('socket hang up');
      return new Response(page(['1']));
    }) as unknown as typeof fetch;
    expect((await fetchQuery({ categories_tags: 'x' }, opts(fn))).products).toEqual([{ code: '1' }]);
    expect(calls).toBe(2);
  });

  it('ignores the cache when refresh is set', async () => {
    const first = (async () => new Response(page(['old']))) as unknown as typeof fetch;
    await fetchQuery({ categories_tags: 'x' }, opts(first));
    const second = (async () => new Response(page(['new']))) as unknown as typeof fetch;
    expect((await fetchQuery({ categories_tags: 'x' }, opts(second))).products).toEqual([{ code: 'old' }]);
    expect((await fetchQuery({ categories_tags: 'x' }, opts(second, { refresh: true }))).products).toEqual([{ code: 'new' }]);
  });
});

function stats(drinks: number, brands: number): ScopeStats {
  return {
    label: 'US',
    offProducts: 10,
    rejected: {},
    ambiguous: 0,
    drinks,
    brands,
    barcodes: drinks,
    sugarFreeDrinks: 0,
    multipackBarcodes: 0,
    pct: {
      drinksWithCaffeine: 0,
      drinksWithSugar: 0,
      drinksWithAnyFrontImage: 0,
      drinksWithUsableImage: 0,
      drinksLaunchReady: 0,
      barcodesWithSize: 0,
      barcodesWithCaffeine: 0,
    },
    brandsWithThreePlusDrinks: 0,
    singleBarcodeBrands: 0,
    topBrands: [],
    rarity: { common: 0, uncommon: 0, regional: 0, limited: 0, discontinued: 0 },
    rarityNearBoundary: 0,
    problems: {
      nearDuplicates: [],
      caffeineSpread: [],
      sugarFreeConflicts: [],
      originalCatchAll: [],
      caffeineImplausible: 0,
      unknownSize: 0,
      oddSizes: 0,
    },
    imageUploaders: [],
  };
}

const coverage = { fetchedAt: '2026-11-24T00:00:00Z', globalCategoryCount: 5573, usCount: 867, usFetched: 867 };

describe('renderGenerated', () => {
  it('says how far short of the launch target the US set is', () => {
    const out = renderGenerated(null, stats(TARGET_DRINKS - 10, TARGET_BRANDS), coverage);
    expect(out).toContain('short by 11');
    expect(out).toContain('short by 1');
    expect(out).toContain('not yet collected');
  });

  it('reports a beaten target', () => {
    expect(renderGenerated(null, stats(TARGET_DRINKS + 1, TARGET_BRANDS + 1), coverage).match(/beaten/g)).toHaveLength(2);
  });
});
