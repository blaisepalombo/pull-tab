import { gtinCandidates, type BarcodeFormat, type Gtin14 } from '@app/shared/gtin';
import type { Brand, CatalogSyncResponse, Drink, Id, RegionCode, Variant } from '@app/shared/types';
import { Emitter, type KeyValueStorage } from '../storage';
import type { CatalogSource } from './CatalogSource';

const STORAGE_KEY = 'catalog:v1';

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

  constructor(private readonly storage: KeyValueStorage) {
    super();
  }

  getSnapshot = (): CatalogView => this.view;

  /** Restores the saved snapshot. A corrupt snapshot is dropped and synced again from scratch. */
  async load(): Promise<void> {
    const raw = await this.storage.get(STORAGE_KEY);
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
    } catch {
      await this.storage.remove(STORAGE_KEY);
    }
  }

  /**
   * Pulls every waiting change, page by page, then saves. If a page fails (offline),
   * the pages already applied are kept and the stored catalog stays usable (D-11).
   */
  async syncAll(source: CatalogSource): Promise<void> {
    try {
      let more = true;
      while (more) {
        const page = await source.sync(this.cursor);
        this.apply(page);
        this.cursor = page.cursor;
        more = page.hasMore;
      }
    } finally {
      await this.save();
      this.publish(true);
    }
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
    await this.storage.set(STORAGE_KEY, JSON.stringify(data));
  }

  private publish(ready: boolean): void {
    this.view = new CatalogView(new Map(this.brands), new Map(this.drinks), new Map(this.variants), ready);
    this.emit();
  }
}
