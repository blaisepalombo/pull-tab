import type { PendingDrink } from '@app/shared';
import type { Id } from '@app/shared/types';
import { Emitter, type KeyValueStorage } from '../storage';

/** A pending drink on this phone, with the front photo taken for it here (never uploaded yet). */
export interface StoredPendingDrink extends PendingDrink {
  /** A local file: the re-encoded front photo, EXIF stripped (D-20). Null when none was taken. */
  photoUri: string | null;
}

const key = (userId: Id) => `pendingDrinks:v1:${userId}`;

/**
 * Your pending drinks (D-37): ones you added with quick-add, waiting for review. Catalog sync never
 * carries them, so they live here, per user, and the catalog view lays them over the catalog. The
 * server's `GET /me/pending-drinks` is the authority; a drink drops out once it's approved (it then
 * arrives through catalog sync) or removed.
 */
export class PendingDrinksStore extends Emitter {
  private userId: Id | null = null;
  private items: StoredPendingDrink[] = [];
  private generation = 0;

  constructor(private readonly storage: KeyValueStorage) {
    super();
  }

  getSnapshot = (): readonly StoredPendingDrink[] => this.items;

  async setUser(userId: Id | null): Promise<void> {
    const generation = ++this.generation;
    if (userId === this.userId) return;
    this.userId = userId;
    this.items = [];
    this.emit();
    if (!userId) return;
    const raw = await this.storage.get(key(userId)).catch(() => null);
    if (generation !== this.generation) return;
    try {
      const saved = raw ? (JSON.parse(raw) as unknown) : [];
      this.items = Array.isArray(saved) ? saved.filter(isStored) : [];
    } catch {
      await this.storage.remove(key(userId)).catch(() => undefined);
    }
    this.emit();
  }

  /** A drink just added on this phone. */
  async add(userId: Id, drink: PendingDrink, photoUri: string | null): Promise<void> {
    if (userId !== this.userId) return;
    this.items = [...this.items.filter((p) => p.drink.id !== drink.drink.id), { ...drink, photoUri }];
    await this.save();
  }

  /**
   * The server's list replaces this one; a photo taken here stays with its drink. `exclude` holds
   * drinks an unsent Undo removed (D-41), which the server still lists until it's sent.
   */
  async replace(userId: Id, drinks: PendingDrink[], exclude: ReadonlySet<Id> = new Set()): Promise<void> {
    if (userId !== this.userId) return;
    const photos = new Map(this.items.map((p) => [p.drink.id, p.photoUri]));
    this.items = drinks.filter((d) => !exclude.has(d.drink.id)).map((d) => ({ ...d, photoUri: photos.get(d.drink.id) ?? null }));
    await this.save();
  }

  /** Undo took the drink's last log (D-41): it's no longer yours, and the server removes it once nobody has it. */
  async remove(userId: Id, drinkId: Id): Promise<void> {
    if (userId !== this.userId || !this.items.some((p) => p.drink.id === drinkId)) return;
    this.items = this.items.filter((p) => p.drink.id !== drinkId);
    await this.save();
  }

  private async save(): Promise<void> {
    this.emit();
    if (this.userId) await this.storage.set(key(this.userId), JSON.stringify(this.items)).catch(() => undefined);
  }
}

function isStored(v: unknown): v is StoredPendingDrink {
  const p = v as Partial<StoredPendingDrink> | null;
  return !!p && typeof p.drink?.id === 'string' && typeof p.brand?.id === 'string' && Array.isArray(p.variants);
}
