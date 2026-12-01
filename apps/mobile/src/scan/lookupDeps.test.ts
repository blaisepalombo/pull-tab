import type { ApiClient } from '../data/api/ApiClient';
import { CatalogStore } from '../data/catalog/CatalogStore';
import { SeedCatalogSource } from '../data/catalog/SeedCatalogSource';
import { memoryStorage } from '../data/storage';
import { barcodeLookupDeps, LOOKUP_TIMEOUT_MS } from './lookupDeps';

const catalog = new CatalogStore(memoryStorage());
const catalogSource = new SeedCatalogSource();

describe('barcodeLookupDeps', () => {
  it('has only the phone catalog in the offline demo build', () => {
    const deps = barcodeLookupDeps({ api: null, catalog, catalogSource });
    expect(deps.lookup).toBeUndefined();
    expect(deps.remember).toBeUndefined();
    expect(deps.catalog()).toBe(catalog.getSnapshot());
  });

  it('asks GET /barcodes with the format, a short timeout and no sign-in', async () => {
    const request = jest.fn(async () => ({ candidates: [], matches: [] }));
    const deps = barcodeLookupDeps({ api: { request } as unknown as ApiClient, catalog, catalogSource });
    await deps.lookup!('0123 4567', 'upc_e');
    expect(request).toHaveBeenCalledWith('GET', '/barcodes/0123%204567', { query: { format: 'upc_e' }, timeoutMs: LOOKUP_TIMEOUT_MS });
  });

  it('puts a found drink on the phone and syncs the catalog', async () => {
    const remember = jest.spyOn(catalog, 'remember').mockImplementation(() => undefined);
    const syncAll = jest.spyOn(catalog, 'syncAll').mockResolvedValue(undefined as never);
    const deps = barcodeLookupDeps({ api: { request: jest.fn() } as unknown as ApiClient, catalog, catalogSource });
    const match = { drink: { id: 'd1' }, variant: { gtin: 'g' } } as never;
    deps.remember!(match);
    await deps.syncCatalog!();
    expect(remember).toHaveBeenCalledWith({ id: 'd1' }, { gtin: 'g' });
    expect(syncAll).toHaveBeenCalledWith(catalogSource);
  });
});
