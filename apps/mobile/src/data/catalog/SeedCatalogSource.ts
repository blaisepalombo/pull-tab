import type { CatalogSyncResponse } from '@app/shared/types';
import type { CatalogSource } from './CatalogSource';
import { demoCatalog, DEMO_CATALOG_VERSION } from '../seed/demoCatalog';

/**
 * Serves the bundled demo catalog in pages, the same way the API will, so the
 * store's `hasMore` loop runs for real. A cursor from another seed version restarts
 * from the beginning.
 */
export class SeedCatalogSource implements CatalogSource {
  readonly key = 'seed';

  constructor(
    private readonly pageSize = 12,
    private readonly catalog = demoCatalog,
    private readonly version = DEMO_CATALOG_VERSION,
  ) {}

  async sync(since: string | null): Promise<CatalogSyncResponse> {
    const done = `${this.version}:done`;
    const empty = { brandIds: [], drinkIds: [], gtins: [] };
    if (since === done) {
      return { brands: [], drinks: [], variants: [], removed: empty, cursor: done, hasMore: false };
    }
    const prefix = `${this.version}:`;
    const offset = since?.startsWith(prefix) ? Number(since.slice(prefix.length)) || 0 : 0;
    const drinks = this.catalog.drinks.slice(offset, offset + this.pageSize);
    const ids = new Set(drinks.map((d) => d.id));
    const next = offset + drinks.length;
    const hasMore = next < this.catalog.drinks.length;
    return {
      brands: offset === 0 ? this.catalog.brands : [],
      drinks,
      variants: this.catalog.variants.filter((v) => ids.has(v.drinkId)),
      removed: empty,
      cursor: hasMore ? `${prefix}${next}` : done,
      hasMore,
    };
  }
}
