import { gtinCandidates, type BarcodeFormat, type Gtin14 } from '@app/shared/gtin';
import type { Brand, CatalogSyncResponse, Drink, Id, RegionCode, Variant } from '@app/shared/types';
import { Emitter, type KeyValueStorage } from '../storage';
import { ResyncRequired, type CatalogSource } from './CatalogSource';

/** The seed keeps the original key so existing installs keep their snapshot. */
function storageKey(sourceKey: string): string {
  return sourceKey === 'seed' ? 'catalog:v1' : `catalog:v1:${sourceKey}`;
}

interface Persisted {
  brands: Brand[];
  drinks: Drink[];
  variants: Variant[];
  cursor: string | null;
}

/** Read-only view of the stored catalog. A new object after every change. */
export class CatalogView {
  readonly drinks: readonly Drink[];
  private readonly brandsById: ReadonlyMap<Id, Brand>;
  private readonly drinksById: ReadonlyMap<Id, Drink>;
  private readonly variantsByDrink: ReadonlyMap<Id, Variant[]>;
  private readonly variantsByGtin: ReadonlyMap<Gtin14, Variant>;

  constructor(
    brands: ReadonlyMap<Id, Brand>,
    drinks: ReadonlyMap<Id, Drink>,
    variants: ReadonlyMap<Gtin14, Variant>,
    readonly ready: boolean,
    /** The last sync didn't finish; what's shown is the stored catalog (D-11). */
    readonly syncFailed = false,
  ) {
    this.brandsById = brands;
    this.drinksById = drinks;
    this.variantsByGtin = variants;
    this.drinks = [...drinks.values()].sort((a, b) => a.catalogNumber - b.catalogNumber);
    const byDrink = new Map<Id, Variant[]>();
    for (const v of variants.values()) byDrink.set(v.drinkId, [...(byDrink.get(v.drinkId) ?? []), v]);
    this.variantsByDrink = byDrink;
  }

  get brands(): Brand[] {
    return [...this.brandsById.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  brand(id: Id): Brand | undefined {
    return this.brandsById.get(id);
  }

  drink(id: Id): Drink | undefined {
    return this.drinksById.get(id);
  }

  variantsFor(drinkId: Id): Variant[] {
    return this.variantsByDrink.get(drinkId) ?? [];
  }

  /** Drinks sold in a region, in catalog-number order. */
  drinksInRegion(region: RegionCode): Drink[] {
    return this.drinks.filter((d) => d.regions.includes(region));
  }

  /** Looks a scanned barcode up locally (D-11). Raw input is always normalized first (D-03). */
  findByBarcode(raw: string, format?: BarcodeFormat): { drink: Drink; variant: Variant } | undefined {
    for (const gtin of gtinCandidates(raw, format)) {
      const variant = this.variantsByGtin.get(gtin);
      const drink = variant && this.drinksById.get(variant.drinkId);
      if (variant && drink) return { drink, variant };
    }
    return undefined;
  }
}

/** The catalog stored on the phone (D-11): a persisted snapshot plus the sync cursor. */
export class CatalogStore extends Emitter {
  private brands = new Map<Id, Brand>();
  private drinks = new Map<Id, Drink>();
  private variants = new Map<Gtin14, Variant>();
  private cursor: string | null = null;
  private view = new CatalogView(new Map(), new Map(), new Map(), false);

  private readonly storageKey: string;
  /** True when the last sync stopped early (offline or server down). */
  private failed = false;

  constructor(
    private readonly storage: KeyValueStorage,
    sourceKey = 'seed',
  ) {
    super();
    this.storageKey = storageKey(sourceKey);
  }

  getSnapshot = (): CatalogView => this.view;

  /** Restores the saved snapshot. A corrupt snapshot is dropped and synced again from scratch. */
  async load(): Promise<void> {
    const raw = await this.storage.get(this.storageKey);
    if (!raw) return;
    try {
      const saved = JSON.parse(raw) as Partial<Persisted> | null;
      if (!saved || !Array.isArray(saved.brands) || !Array.isArray(saved.drinks) || !Array.isArray(saved.variants)) {
        throw new Error('Saved catalog has the wrong shape');
      }
      const brands = new Map(saved.brands.map((b) => [b.id, b]));
      const drinks = new Map(saved.drinks.map((d) => [d.id, d]));
      const variants = new Map(saved.variants.map((v) => [v.gtin, v]));
      this.brands = brands;
      this.drinks = drinks;
      this.variants = variants;
      this.cursor = typeof saved.cursor === 'string' ? saved.cursor : null;
      // A stored catalog is usable before any sync (D-11).
      if (drinks.size > 0) this.publish(true);
    } catch {
      await this.storage.remove(this.storageKey);
    }
  }

  /**
   * Pulls every waiting change, page by page, then saves. If a page fails (offline),
   * the pages already applied are kept and the stored catalog stays usable (D-11).
   */
  private syncing: Promise<void> | null = null;

  /** Single-flight: overlapping callers share one sync, since they share the cursor and maps. */
  syncAll(source: CatalogSource): Promise<void> {
    this.syncing ??= this.runSync(source).finally(() => {
      this.syncing = null;
    });
    return this.syncing;
  }

  private async runSync(source: CatalogSource): Promise<void> {
    let ok = false;
    try {
      let restarted = false;
      let more = true;
      while (more) {
        let page: CatalogSyncResponse;
        try {
          page = await source.sync(this.cursor);
        } catch (e) {
          // The server rebuilt its catalog: drop ours and page through it again, once.
          if (!(e instanceof ResyncRequired) || restarted) throw e;
          restarted = true;
          this.reset();
          continue;
        }
        this.apply(page);
        this.cursor = page.cursor;
        more = page.hasMore;
      }
      ok = true;
    } finally {
      this.failed = !ok;
      await this.save();
      this.publish(true);
    }
  }

  private reset(): void {
    this.brands = new Map();
    this.drinks = new Map();
    this.variants = new Map();
    this.cursor = null;
  }

  private apply(page: CatalogSyncResponse): void {
    for (const b of page.brands) this.brands.set(b.id, b);
    for (const d of page.drinks) this.drinks.set(d.id, d);
    for (const v of page.variants) this.variants.set(v.gtin, v);
    for (const id of page.removed.brandIds) this.brands.delete(id);
    for (const g of page.removed.gtins) this.variants.delete(g);
    for (const id of page.removed.drinkIds) {
      this.drinks.delete(id);
      for (const [g, v] of this.variants) if (v.drinkId === id) this.variants.delete(g);
    }
  }

  private async save(): Promise<void> {
    const data: Persisted = {
      brands: [...this.brands.values()],
      drinks: [...this.drinks.values()],
      variants: [...this.variants.values()],
      cursor: this.cursor,
    };
    await this.storage.set(this.storageKey, JSON.stringify(data));
  }

  private publish(ready: boolean): void {
    this.view = new CatalogView(new Map(this.brands), new Map(this.drinks), new Map(this.variants), ready, this.failed);
    this.emit();
  }
}
