import { computeCheckDigit } from '@app/shared/gtin';
import type { CatalogSyncResponse } from '@app/shared/types';
import { DEMO_CATALOG_VERSION, demoCatalog } from '../seed/demoCatalog';
import { memoryStorage } from '../storage';
import type { CatalogSource } from './CatalogSource';
import { CatalogStore } from './CatalogStore';
import { SeedCatalogSource } from './SeedCatalogSource';

const empty = { brandIds: [], drinkIds: [], gtins: [] };

describe('CatalogStore', () => {
  it('pages through the whole seed and sorts by catalog number', async () => {
    const source = new SeedCatalogSource(5);
    const spy = jest.spyOn(source, 'sync');
    const store = new CatalogStore(memoryStorage());
    await store.syncAll(source);
    const view = store.getSnapshot();
    expect(view.ready).toBe(true);
    expect(view.drinks).toHaveLength(demoCatalog.drinks.length);
    expect(spy.mock.calls.length).toBe(Math.ceil(demoCatalog.drinks.length / 5));
    const numbers = view.drinks.map((d) => d.catalogNumber);
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
  });

  it('only shows drinks in the region', async () => {
    const store = new CatalogStore(memoryStorage());
    await store.syncAll(new SeedCatalogSource());
    const view = store.getSnapshot();
    expect(view.drinksInRegion('US').every((d) => d.regions.includes('US'))).toBe(true);
    expect(view.drinksInRegion('US').length).toBeLessThan(view.drinks.length);
  });

  it('saves the snapshot and cursor, so a restart asks only for changes', async () => {
    const storage = memoryStorage();
    await new CatalogStore(storage).syncAll(new SeedCatalogSource());
    const restarted = new CatalogStore(storage);
    await restarted.load();
    const source = new SeedCatalogSource();
    const spy = jest.spyOn(source, 'sync');
    await restarted.syncAll(source);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]).toBe(`${DEMO_CATALOG_VERSION}:done`);
    expect(restarted.getSnapshot().drinks).toHaveLength(demoCatalog.drinks.length);
  });

  it('applies removals of drinks and their barcodes', async () => {
    const store = new CatalogStore(memoryStorage());
    await store.syncAll(new SeedCatalogSource());
    const victim = demoCatalog.drinks[0]!;
    const removal: CatalogSource = {
      key: 'seed',
      sync: async (): Promise<CatalogSyncResponse> => ({
        brands: [], drinks: [], variants: [], removed: { ...empty, drinkIds: [victim.id] }, cursor: 'x', hasMore: false,
      }),
    };
    await store.syncAll(removal);
    const view = store.getSnapshot();
    expect(view.drink(victim.id)).toBeUndefined();
    expect(view.variantsFor(victim.id)).toEqual([]);
  });

  it('drops a corrupt saved snapshot instead of crashing', async () => {
    const storage = memoryStorage({ 'catalog:v2': '{not json' });
    const store = new CatalogStore(storage);
    await expect(store.load()).resolves.toBeUndefined();
    expect(await storage.get('catalog:v2')).toBeNull();
  });

  it.each(['null', '{}', '{"brands":[],"drinks":"x","variants":[]}'])('drops a saved snapshot with the wrong shape: %s', async (raw) => {
    const storage = memoryStorage({ 'catalog:v2': raw });
    const store = new CatalogStore(storage);
    await store.load();
    expect(await storage.get('catalog:v2')).toBeNull();
    await store.syncAll(new SeedCatalogSource());
    expect(store.getSnapshot().drinks).toHaveLength(demoCatalog.drinks.length);
  });

  it('shares one sync between overlapping callers', async () => {
    const source = new SeedCatalogSource(5);
    const spy = jest.spyOn(source, 'sync');
    const store = new CatalogStore(memoryStorage());
    await Promise.all([store.syncAll(source), store.syncAll(source), store.syncAll(source)]);
    expect(spy.mock.calls.length).toBe(Math.ceil(demoCatalog.drinks.length / 5));
  });

  it('stays usable when a sync page fails (offline)', async () => {
    const store = new CatalogStore(memoryStorage());
    const failing: CatalogSource = { key: 'seed', sync: async () => Promise.reject(new Error('offline')) };
    await expect(store.syncAll(failing)).rejects.toThrow('offline');
    expect(store.getSnapshot().ready).toBe(true);
  });

  describe('findByBarcode', () => {
    let store: CatalogStore;
    beforeAll(async () => {
      store = new CatalogStore(memoryStorage());
      await store.syncAll(new SeedCatalogSource());
    });

    it('finds a drink from raw UPC-A and EAN-13 scanner output', () => {
      const variant = demoCatalog.variants[0]!;
      const upcA = variant.gtin.slice(2);
      const ean13 = variant.gtin.slice(1);
      expect(store.getSnapshot().findByBarcode(upcA, 'upc_a')?.drink.id).toBe(variant.drinkId);
      expect(store.getSnapshot().findByBarcode(ean13, 'ean13')?.drink.id).toBe(variant.drinkId);
    });

    it('maps a multipack barcode to the single-can drink', () => {
      const pack = demoCatalog.variants.find((v) => v.packCount > 1)!;
      const hit = store.getSnapshot().findByBarcode(pack.gtin);
      expect(hit?.drink.id).toBe(pack.drinkId);
      expect(hit?.variant.packCount).toBe(pack.packCount);
    });

    it('returns nothing for an unknown or invalid barcode', () => {
      const body = '01234567890';
      expect(store.getSnapshot().findByBarcode(`${body}${computeCheckDigit(body)}`)).toBeUndefined();
      expect(store.getSnapshot().findByBarcode('not a barcode')).toBeUndefined();
    });
  });
});

describe('CatalogStore storage version (D-33)', () => {
  it('ignores and removes a v1 snapshot, so drinks download again with factual tags', async () => {
    const storage = memoryStorage({ 'catalog:v1': JSON.stringify({ brands: [], drinks: demoCatalog.drinks, variants: [], cursor: 'seed-v1:done' }) });
    const store = new CatalogStore(storage);
    await store.load();
    expect(store.getSnapshot().drinks).toHaveLength(0);
    expect(await storage.get('catalog:v1')).toBeNull();
  });
});
