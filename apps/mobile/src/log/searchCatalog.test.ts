import { CatalogStore } from '../data/catalog/CatalogStore';
import { SeedCatalogSource } from '../data/catalog/SeedCatalogSource';
import { demoCatalog, demoDrinkId } from '../data/seed/demoCatalog';
import { memoryStorage } from '../data/storage';
import { searchCatalog } from './searchCatalog';

let store: CatalogStore;
beforeAll(async () => {
  store = new CatalogStore(memoryStorage());
  await store.syncAll(new SeedCatalogSource());
});

const search = (q: string) => searchCatalog(store.getSnapshot(), 'US', q).map((d) => d.catalogNumber);

describe('searchCatalog', () => {
  it('returns nothing for an empty query', () => {
    expect(search('   ')).toEqual([]);
  });

  it('matches every word against brand and flavor, ignoring case', () => {
    expect(search('halden lime')).toEqual([412]);
    expect(search('ZERO')).toContain(88);
  });

  it('matches the product line', () => {
    expect(search('night shift')).toEqual([547]);
  });

  it('only searches the region', () => {
    expect(search('rhubarb')).toEqual([]);
  });

  it('reads digits as a barcode and normalizes them (D-03)', () => {
    const variant = demoCatalog.variants.find((v) => v.drinkId === demoDrinkId(412))!;
    expect(search(variant.gtin.slice(2))).toEqual([412]);
    expect(search(variant.gtin)).toEqual([412]);
    const upc = variant.gtin.slice(2);
    expect(search(`${upc.slice(0, 1)} ${upc.slice(1, 6)} ${upc.slice(6, 11)} ${upc.slice(11)}`)).toEqual([412]);
    expect(search(`${upc.slice(0, 6)}-${upc.slice(6)}`)).toEqual([412]);
    expect(search('000000000000')).toEqual([]);
  });
});
