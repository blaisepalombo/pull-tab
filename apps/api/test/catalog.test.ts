import type { CatalogSyncResponse } from '@app/shared';
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { encodeCursor } from '../src/lib/cursor';
import { demoBrands, demoDrinks, demoVariants } from '../seed/demoCatalog';
import { call, expectError, resetDb } from './helpers/app';

beforeEach(resetDb);

async function syncAll(since?: string, limit = 3): Promise<{ pages: CatalogSyncResponse[]; cursor: string }> {
  const pages: CatalogSyncResponse[] = [];
  let cursor = since;
  for (let i = 0; i < 100; i++) {
    const query = new URLSearchParams({ limit: String(limit), ...(cursor ? { since: cursor } : {}) });
    const res = await call<CatalogSyncResponse>('GET', `/catalog/sync?${query}`);
    expect(res.status).toBe(200);
    pages.push(res.body);
    cursor = res.body.cursor;
    if (!res.body.hasMore) return { pages, cursor };
  }
  throw new Error('sync never finished');
}

const ids = <T>(pages: CatalogSyncResponse[], pick: (p: CatalogSyncResponse) => T[]) => pages.flatMap(pick);

describe('GET /catalog/sync', () => {
  it('pages through the whole catalog on first sync', async () => {
    const { pages } = await syncAll(undefined, 3);
    expect(pages.length).toBeGreaterThan(1);
    expect(ids(pages, (p) => p.brands.map((b) => b.id)).sort()).toEqual(demoBrands.map((b) => b.id).sort());
    expect(ids(pages, (p) => p.drinks.map((d) => d.id)).sort()).toEqual(demoDrinks.map((d) => d.id).sort());
    expect(ids(pages, (p) => p.variants.map((v) => v.gtin)).sort()).toEqual(demoVariants.map((v) => v.gtin).sort());
    const drink = ids(pages, (p) => p.drinks).find((d) => d.id === demoDrinks[1].id)!;
    expect(drink).toMatchObject({
      catalogNumber: 2,
      sugarFree: true,
      regions: ['US'],
      image: null,
      firstLoggedBy: null,
      colors: { primary: '#F2EFE6', secondary: '#2E5E8C', accent: '#E8B04A' },
    });
  });

  it('sends factual tags and no rarity on every synced drink (D-33)', async () => {
    const drinks = (await syncAll(undefined, 1000)).pages.flatMap((p) => p.drinks);
    expect(drinks.length).toBeGreaterThan(0);
    for (const d of drinks) {
      expect(d).not.toHaveProperty('rarity');
      expect(typeof d.limitedEdition).toBe('boolean');
    }
    expect(drinks.find((d) => d.flavor === 'Night Plum')?.limitedEdition).toBe(true);
  });

  it('returns the stored catalogId, the same on every page (D-22)', async () => {
    const first = await call<CatalogSyncResponse>('GET', '/catalog/sync?limit=1');
    const next = await call<CatalogSyncResponse>('GET', `/catalog/sync?since=${first.body.cursor}`);
    expect(first.body.catalogId).toMatch(/^[0-9a-f]{32}$/);
    expect(next.body.catalogId).toBe(first.body.catalogId);
    const row = await env.DB.prepare('SELECT catalog_id FROM catalog_meta').first<{ catalog_id: string }>();
    expect(row?.catalog_id).toBe(first.body.catalogId);
    // The table holds exactly one row.
    await expect(env.DB.prepare("INSERT INTO catalog_meta (id, catalog_id) VALUES (2, 'x')").run()).rejects.toThrow();
  });

  it('handles a page that ends exactly at the last change', async () => {
    const total = demoBrands.length + demoDrinks.length + demoVariants.length;
    const first = await call<CatalogSyncResponse>('GET', `/catalog/sync?limit=${total}`);
    expect(first.body.hasMore).toBe(false);
    const next = await call<CatalogSyncResponse>('GET', `/catalog/sync?since=${first.body.cursor}`);
    expect(next.body).toMatchObject({ brands: [], drinks: [], variants: [], hasMore: false, cursor: first.body.cursor });
  });

  it('returns only what changed since the cursor, including removals', async () => {
    const { cursor } = await syncAll(undefined, 1000);
    const [renamed, deletedDrink, regionDrink] = [demoDrinks[0], demoDrinks[5], demoDrinks[3]];
    const deletedVariants = demoVariants.filter((v) => v.drinkId === deletedDrink.id).map((v) => v.gtin);
    const removedVariant = demoVariants.find((v) => v.drinkId === renamed.id)!.gtin;
    await env.DB.batch([
      env.DB.prepare(`UPDATE drinks SET flavor = 'Glacier Citrus Classic', updated_at = '2026-11-20T00:00:00.000Z' WHERE id = ?`).bind(renamed.id),
      // Deleting a drink cascades to its variants and regions; all must show as removed.
      env.DB.prepare('DELETE FROM drinks WHERE id = ?').bind(deletedDrink.id),
      env.DB.prepare('DELETE FROM variants WHERE gtin = ?').bind(removedVariant),
      env.DB.prepare(`INSERT INTO drink_regions (drink_id, region) VALUES (?, 'CA')`).bind(regionDrink.id),
    ]);

    const { pages } = await syncAll(cursor, 2);
    const changedDrinks = ids(pages, (p) => p.drinks);
    expect(changedDrinks.map((d) => d.id).sort()).toEqual([renamed.id, regionDrink.id].sort());
    expect(changedDrinks.find((d) => d.id === renamed.id)!.flavor).toBe('Glacier Citrus Classic');
    expect(changedDrinks.find((d) => d.id === regionDrink.id)!.regions).toEqual(['CA', 'US']);
    expect(ids(pages, (p) => p.removed.drinkIds)).toEqual([deletedDrink.id]);
    expect(ids(pages, (p) => p.removed.gtins).sort()).toEqual([...deletedVariants, removedVariant].sort());
    expect(ids(pages, (p) => p.brands)).toEqual([]);
    expect(ids(pages, (p) => p.variants)).toEqual([]);
  });

  it('brings back an entity that was deleted and re-added', async () => {
    const { cursor } = await syncAll(undefined, 1000);
    const v = demoVariants[0]!;
    await env.DB.prepare('DELETE FROM variants WHERE gtin = ?').bind(v.gtin).run();
    await env.DB.prepare(
      `INSERT INTO variants (gtin, drink_id, size_ml, pack_count, updated_at) VALUES (?, ?, 355, 1, '2026-11-21T00:00:00.000Z')`,
    )
      .bind(v.gtin, v.drinkId)
      .run();
    const { pages } = await syncAll(cursor, 1000);
    expect(ids(pages, (p) => p.variants.map((x) => x.gtin))).toEqual([v.gtin]);
    expect(ids(pages, (p) => p.removed.gtins)).toEqual([]);
  });

  it('sends an unknown size as null, never a guess (D-30)', async () => {
    const { cursor } = await syncAll(undefined, 1000);
    const drink = demoDrinks[0];
    const gtin = '00200000000999';
    await env.DB.prepare(
      `INSERT INTO variants (gtin, drink_id, size_ml, pack_count, updated_at) VALUES (?, ?, NULL, 1, '2026-11-25T00:00:00.000Z')`,
    )
      .bind(gtin, drink.id)
      .run();
    const { pages } = await syncAll(cursor, 1000);
    const synced = pages.flatMap((p) => p.variants).find((v) => v.gtin === gtin);
    expect(synced).toMatchObject({ gtin, sizeMl: null, caffeineMg: null, sugarG: null });

    const res = await call('GET', `/drinks/${drink.id}`);
    expect(res.status).toBe(200);
    expect(res.body.variants.find((v: { gtin: string }) => v.gtin === gtin)).toMatchObject({ sizeMl: null });
  });

  it('rejects a malformed cursor and an over-large limit', async () => {
    expectError(await call('GET', '/catalog/sync?since=garbage'), 400, 'validation_failed');
    expectError(await call('GET', `/catalog/sync?since=${encodeCursor('12')}`), 400, 'validation_failed');
    expectError(await call('GET', `/catalog/sync?since=${encodeCursor(-1)}`), 400, 'validation_failed');
    expectError(await call('GET', '/catalog/sync?limit=0'), 400, 'validation_failed');
    expectError(await call('GET', '/catalog/sync?limit=1001'), 400, 'validation_failed');
  });

  it('asks for a full resync when the cursor is ahead of the catalog', async () => {
    expectError(await call('GET', `/catalog/sync?since=${encodeCursor(10_000_000)}`), 409, 'resync_required');
  });
});

describe('GET /drinks/:id', () => {
  it('returns the drink with its brand and variants', async () => {
    const drink = demoDrinks[0];
    const res = await call('GET', `/drinks/${drink.id}`);
    expect(res.status).toBe(200);
    expect(res.body.drink).toMatchObject({ id: drink.id, flavor: 'Glacier Citrus', limitedEdition: false, status: 'active' });
    expect(res.body.drink).not.toHaveProperty('rarity');
    const limited = await call('GET', `/drinks/${demoDrinks[2].id}`);
    expect(limited.body.drink).toMatchObject({ flavor: 'Night Plum', limitedEdition: true });
    expect(res.body.brand).toMatchObject({ id: drink.brandId, name: 'Halden' });
    expect(res.body.variants.map((v: { gtin: string }) => v.gtin).sort()).toEqual(
      demoVariants.filter((v) => v.drinkId === drink.id).map((v) => v.gtin).sort(),
    );
  });

  it('returns 404 for an unknown id and 400 for a non-uuid', async () => {
    expectError(await call('GET', `/drinks/${crypto.randomUUID()}`), 404, 'not_found');
    expectError(await call('GET', '/drinks/not-a-uuid'), 400, 'validation_failed');
  });
});

describe('GET /barcodes/:code', () => {
  const upcA = demoVariants[0]!;

  it('finds the same variant from UPC-A, EAN-13 with a leading 0 and GTIN-14', async () => {
    for (const code of [upcA.code, `0${upcA.code}`, upcA.gtin, `${upcA.code.slice(0, 6)} ${upcA.code.slice(6)}`]) {
      const res = await call('GET', `/barcodes/${encodeURIComponent(code)}`);
      expect(res.status).toBe(200);
      expect(res.body.candidates).toEqual([upcA.gtin]);
      expect(res.body.matches).toHaveLength(1);
      expect(res.body.matches[0].variant.gtin).toBe(upcA.gtin);
      expect(res.body.matches[0].drink.id).toBe(upcA.drinkId);
    }
  });

  it('returns no matches for a valid barcode that is not in the catalog', async () => {
    const res = await call('GET', '/barcodes/4006381333931');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ candidates: ['04006381333931'], matches: [] });
  });

  describe('ambiguous 8-digit codes', () => {
    const ambiguous = demoVariants.find((v) => v.code.length === 8)!;
    const upcEReading = '00042000000055';

    it('looks up both readings without a format', async () => {
      const res = await call('GET', `/barcodes/${ambiguous.code}`);
      expect(res.body.candidates).toEqual([ambiguous.gtin, upcEReading]);
      expect(res.body.matches.map((m: { variant: { gtin: string } }) => m.variant.gtin)).toEqual([ambiguous.gtin]);
    });

    it('uses the scanner format when given', async () => {
      const asEan8 = await call('GET', `/barcodes/${ambiguous.code}?format=ean8`);
      expect(asEan8.body.candidates).toEqual([ambiguous.gtin]);
      expect(asEan8.body.matches).toHaveLength(1);
      const asUpcE = await call('GET', `/barcodes/${ambiguous.code}?format=upc_e`);
      expect(asUpcE.body).toEqual({ candidates: [upcEReading], matches: [] });
    });

    it('returns both matches when both readings are in the catalog', async () => {
      await env.DB.prepare(
        `INSERT INTO variants (gtin, drink_id, size_ml, pack_count, updated_at) VALUES (?, ?, 250, 1, '2026-11-01T00:00:00.000Z')`,
      )
        .bind(upcEReading, demoDrinks[3].id)
        .run();
      const res = await call('GET', `/barcodes/${ambiguous.code}`);
      expect(res.body.matches.map((m: { drink: { id: string } }) => m.drink.id)).toEqual([ambiguous.drinkId, demoDrinks[3].id]);
    });
  });

  it.each([
    ['bad check digit', '200000000019', 'bad_check_digit'],
    ['non-numeric', 'ABC123', 'non_numeric'],
    ['all zeros', '000000000000', 'all_zero'],
    ['bad length', '12345', 'bad_length'],
  ])('rejects %s', async (_name, code, reason) => {
    const res = await call('GET', `/barcodes/${code}`);
    expectError(res, 400, 'invalid_barcode');
    expect(res.body.error.details.reason).toBe(reason);
  });

  it('rejects an unknown format', async () => {
    expectError(await call('GET', `/barcodes/${upcA.code}?format=qr`), 400, 'validation_failed');
  });
});
